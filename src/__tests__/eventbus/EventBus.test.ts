import { createEventChannel, EventBus } from '../../eventbus/EventBus';

/** Flush all queued microtasks. */
const flushMicrotasks = (): Promise<void> => Promise.resolve();

describe('EventBus', () => {
  it('should deliver events to subscribers', async () => {
    const bus = new EventBus();
    const received: string[] = [];
    bus.subscribe<string>('msg', (e) => received.push(e));
    bus.publish('msg', 'hello');
    bus.publish('msg', 'world');
    await flushMicrotasks();
    expect(received).toEqual(['hello', 'world']);
  });

  it('should not deliver events after cancellation', async () => {
    const bus = new EventBus();
    const received: number[] = [];
    const token = bus.subscribe<number>('num', (e) => received.push(e));
    bus.publish('num', 1);
    await flushMicrotasks();
    token.cancel();
    bus.publish('num', 2);
    await flushMicrotasks();
    expect(received).toEqual([1]);
  });

  it('should isolate event types', async () => {
    const bus = new EventBus();
    const aEvents: string[] = [];
    const bEvents: string[] = [];
    bus.subscribe<string>('a', (e) => aEvents.push(e));
    bus.subscribe<string>('b', (e) => bEvents.push(e));
    bus.publish('a', 'alpha');
    bus.publish('b', 'beta');
    await flushMicrotasks();
    expect(aEvents).toEqual(['alpha']);
    expect(bEvents).toEqual(['beta']);
  });

  it('does not replay events published before subscribing', async () => {
    const bus = new EventBus();
    const received: string[] = [];
    bus.publish('late', 'missed');
    bus.subscribe<string>('late', (e) => received.push(e));
    bus.publish('late', 'seen');
    await flushMicrotasks();
    expect(received).toEqual(['seen']);
  });

  it('should continue delivering to other handlers when one throws (FIX 11)', async () => {
    const bus = new EventBus();
    const received: string[] = [];
    bus.subscribe<string>('evt', () => {
      throw new Error('handler error');
    });
    bus.subscribe<string>('evt', (e) => received.push(e));
    bus.publish('evt', 'payload');
    await flushMicrotasks();
    expect(received).toEqual(['payload']);
  });

  // FIX 17 — dispose tests
  it('dispose() should clear subscriptions and throw on further publish', async () => {
    const bus = new EventBus();
    const received: string[] = [];
    bus.subscribe<string>('msg', (e) => received.push(e));
    bus.dispose();
    expect(() => bus.publish('msg', 'after-dispose')).toThrow('EventBus has been disposed');
    await flushMicrotasks();
    expect(received).toHaveLength(0);
  });

  it('dispose() should throw on further subscribe', () => {
    const bus = new EventBus();
    bus.dispose();
    expect(() => bus.subscribe('msg', () => {})).toThrow('EventBus has been disposed');
  });

  it('calls onHandlerError when handler throws', async () => {
    const errors: Array<{ error: unknown; event: unknown }> = [];
    const bus = new EventBus({
      onHandlerError: (error, event) => errors.push({ error, event }),
    });
    const handlerError = new Error('boom');
    bus.subscribe<string>('evt', () => {
      throw handlerError;
    });
    bus.publish('evt', 'payload');
    await flushMicrotasks();
    expect(errors).toHaveLength(1);
    expect(errors[0].error).toBe(handlerError);
    expect(errors[0].event).toBe('payload');
  });

  // New: rapid publish delivers all events in order
  it('should deliver all events in order under rapid publish', async () => {
    const bus = new EventBus();
    const received: number[] = [];
    bus.subscribe<number>('tick', (e) => received.push(e));
    for (let i = 0; i < 50; i++) {
      bus.publish('tick', i);
    }
    await flushMicrotasks();
    expect(received).toHaveLength(50);
    expect(received).toEqual(Array.from({ length: 50 }, (_, i) => i));
  });

  it('delivers nothing after cancel, even for events already published', async () => {
    const bus = new EventBus();
    const received: number[] = [];
    const token = bus.subscribe<number>('n', (e) => received.push(e));
    bus.publish('n', 1);
    token.cancel();
    await flushMicrotasks();
    expect(received).toEqual([]);
  });

  it('delivers nothing already published once disposed', async () => {
    const bus = new EventBus();
    const handler = jest.fn();
    bus.subscribe('n', handler);
    bus.publish('n', 1);
    bus.dispose();
    await flushMicrotasks();
    expect(handler).not.toHaveBeenCalled();
  });

  it('double cancel never removes another subscriber', async () => {
    const bus = new EventBus();
    const handler = jest.fn();
    const first = bus.subscribe('n', handler);
    const second = bus.subscribe('n', handler);
    first.cancel();
    first.cancel();
    bus.publish('n', 1);
    await flushMicrotasks();
    expect(handler).toHaveBeenCalledTimes(1);

    second.cancel();
    bus.subscribe('n', handler);
    second.cancel();
    bus.publish('n', 2);
    await flushMicrotasks();
    expect(handler).toHaveBeenLastCalledWith(2);
  });

  it('keeps publish order when a handler publishes', async () => {
    const bus = new EventBus();
    const received: number[] = [];
    bus.subscribe<number>('n', (e) => {
      if (e === 1) bus.publish('n', 3);
    });
    bus.subscribe<number>('n', (e) => received.push(e));
    bus.publish('n', 1);
    bus.publish('n', 2);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(received).toEqual([1, 2, 3]);
  });

  it('reports a rejected async handler', async () => {
    const onHandlerError = jest.fn();
    const bus = new EventBus({ onHandlerError });
    const error = new Error('async boom');
    bus.subscribe('n', () => Promise.reject(error));
    bus.publish('n', 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onHandlerError).toHaveBeenCalledWith(error, 1);
  });

  it('logs handler errors through the console destination by default', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus();
    bus.subscribe('n', () => {
      throw new Error('unhandled');
    });
    bus.publish('n', 1);
    await flushMicrotasks();
    expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('EventBus handler error'));
    consoleSpy.mockRestore();
  });

  it('delivers typed channel events, shared with the same string name', async () => {
    const login = createEventChannel<{ userId: string }>('login');
    const bus = new EventBus();
    const received: string[] = [];
    bus.subscribe(login, (e) => received.push(e.userId));
    bus.publish(login, { userId: 'a' });
    bus.publish('login', { userId: 'b' });
    await flushMicrotasks();
    expect(received).toEqual(['a', 'b']);
  });
});
