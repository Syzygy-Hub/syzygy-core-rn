import { DefaultScheduler, Debouncer, Throttler } from '../../scheduling/Scheduler';

describe('DefaultScheduler', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('should execute after delay', () => {
    const scheduler = new DefaultScheduler();
    const fn = jest.fn();
    scheduler.schedule(100, fn);
    expect(fn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should cancel scheduled tasks', () => {
    const scheduler = new DefaultScheduler();
    const fn = jest.fn();
    const task = scheduler.schedule(100, fn);
    task.cancel();
    expect(task.isCancelled).toBe(true);
    jest.advanceTimersByTime(200);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('Debouncer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('should debounce rapid calls', () => {
    const debouncer = new Debouncer(100);
    const fn = jest.fn();
    debouncer.call(fn);
    debouncer.call(fn);
    debouncer.call(fn);
    jest.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should cancel pending debounced action', () => {
    const debouncer = new Debouncer(100);
    const fn = jest.fn();
    debouncer.call(fn);
    debouncer.cancel();
    jest.advanceTimersByTime(200);
    expect(fn).not.toHaveBeenCalled();
  });

  // New: cancel with no pending action should not throw
  it('runs later calls normally after cancel() with nothing pending', () => {
    const debouncer = new Debouncer(100);
    const fn = jest.fn();
    debouncer.cancel();
    debouncer.call(fn);
    jest.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('Throttler', () => {
  it('drops calls within the interval and never runs them later', () => {
    jest.useFakeTimers();
    const throttler = new Throttler(100);
    const fn = jest.fn();
    throttler.call(fn);
    throttler.call(fn);
    throttler.call(fn);
    jest.advanceTimersByTime(1000);
    expect(fn).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('runs again once the interval has passed, without dropped calls extending it', () => {
    let now = 0;
    const throttler = new Throttler(100, () => now);
    const ran: number[] = [];
    for (now of [0, 50, 99, 100, 150, 200]) {
      throttler.call(() => ran.push(now));
    }
    expect(ran).toEqual([0, 100, 200]);
  });

  it('runs when the clock moves backwards', () => {
    let now = 5000;
    const throttler = new Throttler(100, () => now);
    const fn = jest.fn();
    throttler.call(fn);
    now = 10;
    throttler.call(fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
