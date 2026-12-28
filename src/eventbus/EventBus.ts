/**
 * Typed event bus with publish/subscribe pattern.
 */

import { CoreError } from '../errors/CoreError';
import { ConsoleLogDestination, Logger } from '../logging/Logger';

/** Handler callback for a specific event type. */
export type EventHandler<E> = (event: E) => void;

/** Token returned from subscribe; call cancel() to unsubscribe. */
export interface SubscriptionToken {
  /** Remove this subscription. Calling it again does nothing. */
  cancel(): void;
}

/** A named channel that carries one payload type. Create with {@link createEventChannel}. */
export interface EventChannel<T> {
  /** The event type name. Channels and string event types with equal names share subscribers. */
  readonly name: string;
  /** Type-only marker that makes channels of different payload types incompatible. */
  readonly __payload?: (value: T) => T;
}

/**
 * Create a typed event channel.
 * @param name - The event type name.
 */
export function createEventChannel<T>(name: string): EventChannel<T> {
  return { name };
}

interface Subscription {
  readonly handler: EventHandler<unknown>;
  active: boolean;
}

function defaultHandlerError(error: unknown): void {
  const logger = new Logger();
  logger.addDestination(new ConsoleLogDestination());
  logger.error('EventBus handler error', error instanceof Error ? error : new Error(String(error)));
}

/**
 * Publish/subscribe event bus with string-keyed or typed-channel event types.
 *
 * Handlers run asynchronously via `queueMicrotask`, in publish order. Nothing is
 * delivered after a subscription is cancelled. An error thrown (or a promise
 * rejected) by one handler is reported to `onHandlerError` and does not affect
 * other handlers.
 *
 * @example
 * ```typescript
 * const login = createEventChannel<{ userId: string }>('user:login');
 * const bus = new EventBus();
 * bus.subscribe(login, (e) => e.userId);
 * bus.publish(login, { userId: '42' });
 * ```
 */
export class EventBus {
  private subscriptions = new Map<string, Set<Subscription>>();
  private disposed = false;
  private readonly onHandlerError: (error: unknown, event: unknown) => void;

  constructor(options?: { onHandlerError?: (error: unknown, event: unknown) => void }) {
    this.onHandlerError = options?.onHandlerError ?? defaultHandlerError;
  }

  /**
   * Publish an event to all current subscribers of the given event type.
   * @param eventType - The channel or string key identifying the event type.
   * @param event - The event payload.
   * @throws Error if the EventBus has been disposed.
   */
  publish<E>(eventType: EventChannel<E> | string, event: E): void {
    this.assertUsable();
    const set = this.subscriptions.get(nameOf(eventType));
    for (const subscription of set ?? []) {
      queueMicrotask(() => this.deliver(subscription, event));
    }
  }

  /**
   * Subscribe to events of a given type.
   * @param eventType - The channel or string key identifying the event type.
   * @param handler - Callback invoked when an event of this type is published.
   * @returns A token that can cancel the subscription.
   * @throws Error if the EventBus has been disposed.
   */
  subscribe<E>(eventType: EventChannel<E> | string, handler: EventHandler<E>): SubscriptionToken {
    this.assertUsable();
    const name = nameOf(eventType);
    const set = this.subscriptions.get(name) ?? new Set<Subscription>();
    this.subscriptions.set(name, set);
    const subscription: Subscription = {
      handler: handler as EventHandler<unknown>,
      active: true,
    };
    set.add(subscription);

    return {
      cancel: (): void => {
        if (!subscription.active) {
          return;
        }
        subscription.active = false;
        set.delete(subscription);
        if (set.size === 0 && this.subscriptions.get(name) === set) {
          this.subscriptions.delete(name);
        }
      },
    };
  }

  /**
   * Dispose the EventBus: cancel all subscriptions (including pending deliveries)
   * and mark disposed so further publish/subscribe throws.
   */
  dispose(): void {
    for (const set of this.subscriptions.values()) {
      for (const subscription of set) {
        subscription.active = false;
      }
    }
    this.subscriptions.clear();
    this.disposed = true;
  }

  private assertUsable(): void {
    if (this.disposed) {
      throw new CoreError('disposed', 'EventBus has been disposed');
    }
  }

  private deliver(subscription: Subscription, event: unknown): void {
    if (!subscription.active) {
      return;
    }
    const report = (error: unknown): void => this.onHandlerError(error, event);
    try {
      const result: unknown = subscription.handler(event);
      const promise = result as PromiseLike<unknown> | undefined;
      if (typeof promise?.then === 'function') {
        promise.then(undefined, report);
      }
    } catch (error) {
      report(error);
    }
  }
}

function nameOf<E>(eventType: EventChannel<E> | string): string {
  return typeof eventType === 'string' ? eventType : eventType.name;
}
