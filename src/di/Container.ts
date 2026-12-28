/**
 * Dependency Injection Container
 *
 * Hierarchical container with singleton, transient, and scoped lifetimes and
 * circular dependency detection.
 */

import { CoreError } from '../errors/CoreError';

/** Lifetime strategy for registered dependencies. */
export enum Lifetime {
  /** One instance, resolved with the container that registered it. */
  Singleton = 'singleton',
  /** A new instance is created on every resolution. */
  Transient = 'transient',
  /** One instance per container that resolves it (parent and each child get their own). */
  Scoped = 'scoped',
}

interface CachedInstance {
  readonly value: unknown;
}

interface Registration {
  readonly lifetime: Lifetime;
  readonly factory: (container: Container) => unknown;
  singleton?: CachedInstance;
}

/** Factories currently running, outermost first. Factories are synchronous calls. */
const resolutionChain: { registration: Registration; container: Container }[] = [];

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as PromiseLike<unknown> | null | undefined)?.then === 'function';
}

/**
 * Hierarchical dependency injection container.
 *
 * - **Singleton**: one instance. The factory receives the container that
 *   registered it, so child overrides never leak into a shared instance.
 * - **Scoped**: one instance per resolving container.
 * - **Transient**: a new instance every time.
 *
 * Registering a key again replaces the registration and drops its cached instance.
 *
 * A factory may return a promise: singleton and scoped lifetimes cache the
 * promise, so concurrent resolves share one creation, and a rejected promise is
 * evicted so the next resolve retries. Circular dependencies are detected while
 * factories run synchronously; a cycle entered after an `await` is not detected.
 *
 * @example
 * ```typescript
 * const container = new Container();
 * container.register('greeting', Lifetime.Singleton, () => 'hello');
 * const greeting = container.resolve<string>('greeting');
 * ```
 */
export class Container {
  private registrations = new Map<string, Registration>();
  private scopedInstances = new Map<
    string,
    { registration: Registration; instance: CachedInstance }
  >();
  private parent?: Container;
  private disposed = false;

  /** Create a new container, optionally as a child of a parent container. */
  constructor(parent?: Container) {
    this.parent = parent;
  }

  /**
   * Register a dependency with a given lifetime and factory.
   * @param key - Unique string key for the dependency.
   * @param lifetime - The lifetime strategy.
   * @param factory - Factory function that creates the dependency.
   * @throws Error if the Container has been disposed.
   */
  register<T>(key: string, lifetime: Lifetime, factory: (container: Container) => T): void {
    this.assertUsable();
    this.registrations.set(key, { lifetime, factory });
    this.scopedInstances.delete(key);
  }

  /**
   * Resolve a dependency by key.
   * @param key - The registered key.
   * @returns The resolved instance.
   * @throws Error if the key is not registered, a circular dependency is detected, or the Container has been disposed.
   */
  resolve<T>(key: string): T {
    this.assertUsable();
    const found = this.findRegistration(key);
    if (!found) {
      throw new CoreError('not_registered', `No registration found for key: ${key}`);
    }
    const { registration, owner } = found;
    const { lifetime } = registration;

    if (lifetime === Lifetime.Singleton && registration.singleton) {
      return registration.singleton.value as T;
    }
    if (lifetime === Lifetime.Scoped) {
      const scoped = this.scopedInstances.get(key);
      if (scoped?.registration === registration) {
        return scoped.instance.value as T;
      }
    }

    const target = lifetime === Lifetime.Singleton ? owner : this;
    if (resolutionChain.some((r) => r.registration === registration && r.container === target)) {
      throw new CoreError('circular_dependency', `Circular dependency detected for key: ${key}`);
    }

    let value: unknown;
    resolutionChain.push({ registration, container: target });
    try {
      value = registration.factory(target);
    } finally {
      resolutionChain.pop();
    }

    if (lifetime !== Lifetime.Transient) {
      this.cache(key, registration, value);
    }
    return value as T;
  }

  /**
   * Create a child container that inherits registrations from this container.
   * Scoped dependencies will get fresh instances in the child.
   */
  createChildContainer(): Container {
    return new Container(this);
  }

  /**
   * Drop all registrations and cached instances of this container.
   * The container remains usable after this call.
   */
  resetRegistrations(): void {
    this.registrations.clear();
    this.scopedInstances.clear();
  }

  /**
   * Dispose the container: drop all registrations and cached instances,
   * then mark disposed so further resolve/register throws.
   */
  dispose(): void {
    this.resetRegistrations();
    this.disposed = true;
  }

  private assertUsable(): void {
    if (this.disposed) {
      throw new CoreError('disposed', 'Container has been disposed');
    }
  }

  private cache(key: string, registration: Registration, value: unknown): void {
    const instance: CachedInstance = { value };
    if (registration.lifetime === Lifetime.Singleton) {
      registration.singleton = instance;
    } else {
      this.scopedInstances.set(key, { registration, instance });
    }
    if (isThenable(value)) {
      value.then(undefined, () => {
        if (registration.singleton === instance) {
          registration.singleton = undefined;
        }
        if (this.scopedInstances.get(key)?.instance === instance) {
          this.scopedInstances.delete(key);
        }
      });
    }
  }

  private findRegistration(
    key: string,
  ): { registration: Registration; owner: Container } | undefined {
    const registration = this.registrations.get(key);
    return registration ? { registration, owner: this } : this.parent?.findRegistration(key);
  }
}
