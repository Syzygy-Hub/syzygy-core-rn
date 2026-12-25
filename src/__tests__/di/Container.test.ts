import { Container, Lifetime } from '../../di/Container';

describe('DI Container', () => {
  it('should register and resolve a transient dependency', () => {
    const container = new Container();
    let count = 0;
    container.register<number>('counter', Lifetime.Transient, () => ++count);
    expect(container.resolve<number>('counter')).toBe(1);
    expect(container.resolve<number>('counter')).toBe(2);
  });

  it('should resolve a singleton only once', () => {
    const container = new Container();
    let count = 0;
    container.register<number>('single', Lifetime.Singleton, () => ++count);
    expect(container.resolve<number>('single')).toBe(1);
    expect(container.resolve<number>('single')).toBe(1);
  });

  it('should scope instances per child container', () => {
    const container = new Container();
    let count = 0;
    container.register<number>('scoped', Lifetime.Scoped, () => ++count);
    const child1 = container.createChildContainer();
    const child2 = container.createChildContainer();
    expect(child1.resolve<number>('scoped')).toBe(1);
    expect(child1.resolve<number>('scoped')).toBe(1);
    expect(child2.resolve<number>('scoped')).toBe(2);
  });

  it('should detect circular dependencies', () => {
    const container = new Container();
    container.register('a', Lifetime.Transient, (c) => c.resolve('b'));
    container.register('b', Lifetime.Transient, (c) => c.resolve('a'));
    expect(() => container.resolve('a')).toThrow('Circular dependency');
  });

  it('should throw for unregistered keys', () => {
    const container = new Container();
    expect(() => container.resolve('missing')).toThrow('No registration found');
  });

  // FIX 16 — scoped through parent tests
  it('two child containers should get independent scoped instances', () => {
    const parent = new Container();
    let count = 0;
    parent.register<number>('dep', Lifetime.Scoped, () => ++count);
    const child1 = parent.createChildContainer();
    const child2 = parent.createChildContainer();
    const v1 = child1.resolve<number>('dep');
    const v2 = child2.resolve<number>('dep');
    expect(v1).not.toBe(v2);
    expect(v1).toBe(1);
    expect(v2).toBe(2);
  });

  it('scoped resolved through parent should cache in child scope (not parent)', () => {
    const parent = new Container();
    let count = 0;
    parent.register<number>('dep', Lifetime.Scoped, () => ++count);
    const child = parent.createChildContainer();
    const first = child.resolve<number>('dep');
    const second = child.resolve<number>('dep');
    expect(first).toBe(second); // cached in child
    expect(first).toBe(1);
  });

  // FIX 17 — dispose tests
  it('dispose() should prevent further resolve', () => {
    const container = new Container();
    container.register('key', Lifetime.Singleton, () => 42);
    container.dispose();
    expect(() => container.resolve('key')).toThrow('Container has been disposed');
  });

  it('dispose() should prevent further register', () => {
    const container = new Container();
    container.dispose();
    expect(() => container.register('key', Lifetime.Singleton, () => 42)).toThrow(
      'Container has been disposed',
    );
  });

  it('concurrent resolves of an async singleton share one instance', async () => {
    const container = new Container();
    let count = 0;
    container.register('db', Lifetime.Singleton, async () => {
      await Promise.resolve();
      return { id: ++count };
    });
    const [a, b] = await Promise.all([
      container.resolve<Promise<object>>('db'),
      container.resolve<Promise<object>>('db'),
    ]);
    expect(a).toBe(b);
    expect(count).toBe(1);
  });

  it.each([Lifetime.Singleton, Lifetime.Scoped])(
    'does not keep a rejected %s promise',
    async (lifetime) => {
      const container = new Container();
      let attempts = 0;
      container.register('flaky', lifetime, async () => {
        if (++attempts === 1) throw new Error('first attempt fails');
        return attempts;
      });
      await expect(container.resolve('flaky')).rejects.toThrow('first attempt fails');
      await expect(container.resolve('flaky')).resolves.toBe(2);
    },
  );

  it('recovers after a factory throws', () => {
    const container = new Container();
    let attempts = 0;
    container.register('flaky', Lifetime.Singleton, () => {
      if (++attempts === 1) throw new Error('nope');
      return attempts;
    });
    expect(() => container.resolve('flaky')).toThrow('nope');
    expect(container.resolve('flaky')).toBe(2);
  });

  it('caches an undefined singleton once', () => {
    const container = new Container();
    const factory = jest.fn(() => undefined);
    container.register('none', Lifetime.Singleton, factory);
    container.resolve('none');
    container.resolve('none');
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('detects a real cycle through a child container', () => {
    const parent = new Container();
    parent.register('a', Lifetime.Scoped, (c) => c.resolve('b'));
    parent.register('b', Lifetime.Singleton, (c) => c.resolve('b'));
    expect(() => parent.createChildContainer().resolve('a')).toThrow('Circular dependency');
  });

  it('does not report a cycle for the same key in a different container', () => {
    const parent = new Container();
    parent.register('n', Lifetime.Transient, (c) =>
      c === parent ? 'root' : `child of ${parent.resolve<string>('n')}`,
    );
    expect(parent.createChildContainer().resolve('n')).toBe('child of root');
  });

  it('resolves a singleton with the container that registered it', () => {
    const parent = new Container();
    parent.register('name', Lifetime.Singleton, () => 'parent');
    parent.register('service', Lifetime.Singleton, (c) => c.resolve<string>('name'));
    const child = parent.createChildContainer();
    child.register('name', Lifetime.Singleton, () => 'child');
    expect(child.resolve('service')).toBe('parent');
    expect(parent.resolve('service')).toBe('parent');
  });

  it('gives the parent and each child their own scoped instance', () => {
    const parent = new Container();
    parent.register('dep', Lifetime.Scoped, () => ({}));
    const child = parent.createChildContainer();
    expect(child.resolve('dep')).not.toBe(parent.resolve('dep'));
    expect(parent.resolve('dep')).toBe(parent.resolve('dep'));
  });

  it.each([Lifetime.Singleton, Lifetime.Scoped])(
    're-registering a %s key replaces the cached instance, also for children',
    (lifetime) => {
      const parent = new Container();
      const child = parent.createChildContainer();
      parent.register('k', lifetime, () => 1);
      expect([parent.resolve('k'), child.resolve('k')]).toEqual([1, 1]);
      parent.register('k', lifetime, () => 2);
      expect([parent.resolve('k'), child.resolve('k')]).toEqual([2, 2]);
    },
  );

  it('a disposed parent no longer serves its children', () => {
    const parent = new Container();
    parent.register('k', Lifetime.Singleton, () => 1);
    const child = parent.createChildContainer();
    child.resolve('k');
    parent.dispose();
    expect(() => child.resolve('k')).toThrow('No registration found');
  });

  it('resetRegistrations removes all registrations', () => {
    const container = new Container();
    container.register('key', Lifetime.Singleton, () => 42);
    container.resetRegistrations();
    expect(() => container.resolve('key')).toThrow('No registration found');
  });
});
