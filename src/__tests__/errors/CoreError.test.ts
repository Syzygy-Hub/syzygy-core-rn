import { isRetryable, SyzygyErrorSeverity } from 'syzygy-foundation-rn';
import {
  ConfigRegistry,
  Container,
  CoreError,
  EventBus,
  InMemoryFeatureFlagProvider,
  Lifetime,
  StateStore,
} from '../../index';

function thrownBy(action: () => unknown): CoreError {
  try {
    action();
  } catch (error) {
    return error as CoreError;
  }
  throw new Error('nothing was thrown');
}

function expectCoreError(action: () => unknown, code: string, message: string): void {
  const error = thrownBy(action);
  expect(error).toBeInstanceOf(Error);
  expect(error).toBeInstanceOf(CoreError);
  expect(error.name).toBe('Error');
  expect(error.message).toBe(message);
  expect(error.code.rawValue).toBe(code);
  expect(error.severity).toBe(SyzygyErrorSeverity.Error);
  expect(isRetryable(error)).toBe(false);
}

describe('errors thrown by Core', () => {
  it('type_mismatch for configuration and feature flags', () => {
    const config = new ConfigRegistry();
    config.set<unknown>({ name: 'n', defaultValue: 'x' }, 1);
    expectCoreError(
      () => config.get({ name: 'n', defaultValue: 'x' }),
      'type_mismatch',
      'Type mismatch for config key "n": expected string, got number',
    );
    const flags = new InMemoryFeatureFlagProvider();
    flags.setValue<unknown>({ key: 'f', defaultValue: false }, 'yes');
    expectCoreError(
      () => flags.value({ key: 'f', defaultValue: false }),
      'type_mismatch',
      'Type mismatch for feature flag "f": expected boolean, got string',
    );
  });

  it('not_registered and circular_dependency', () => {
    const container = new Container();
    expectCoreError(
      () => container.resolve('a'),
      'not_registered',
      'No registration found for key: a',
    );
    container.register('a', Lifetime.Transient, (c) => c.resolve('a'));
    expectCoreError(
      () => container.resolve('a'),
      'circular_dependency',
      'Circular dependency detected for key: a',
    );
  });

  it('disposed for the container, event bus and state store', () => {
    const container = new Container();
    const bus = new EventBus();
    const store = new StateStore(0, (s: number) => s);
    container.dispose();
    bus.dispose();
    store.dispose();
    const cases: [() => unknown, string][] = [
      [() => container.resolve('a'), 'Container'],
      [() => container.register('a', Lifetime.Singleton, () => 1), 'Container'],
      [() => bus.publish('e', 1), 'EventBus'],
      [() => bus.subscribe('e', () => undefined), 'EventBus'],
      [() => store.dispatch(1), 'StateStore'],
      [() => store.subscribe(() => undefined), 'StateStore'],
    ];
    for (const [action, name] of cases) {
      expectCoreError(action, 'disposed', `${name} has been disposed`);
    }
  });
});
