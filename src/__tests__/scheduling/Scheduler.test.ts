import { DefaultScheduler, Debouncer, Throttler } from '../../scheduling/Scheduler';
import { createSyzygyTimestamp, SyzygyDuration, TimeProvider } from 'syzygy-foundation-rn';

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

describe('Foundation TimeProvider', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function manualClock(): TimeProvider & { time: number } {
    return {
      time: 0,
      now() {
        return createSyzygyTimestamp(this.time);
      },
      since(timestamp) {
        return SyzygyDuration.milliseconds(this.time - timestamp.millisecondsSinceEpoch);
      },
    };
  }

  it('DefaultScheduler waits until the provider says the delay has passed', () => {
    const clock = manualClock();
    const fn = jest.fn();
    new DefaultScheduler(clock).schedule(100, fn);
    clock.time = 40;
    jest.advanceTimersByTime(100);
    expect(fn).not.toHaveBeenCalled();
    clock.time = 100;
    jest.advanceTimersByTime(60);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('DefaultScheduler can cancel a task that is waiting for the provider', () => {
    const fn = jest.fn();
    const clock = manualClock();
    const task = new DefaultScheduler(clock).schedule(100, fn);
    jest.advanceTimersByTime(250);
    task.cancel();
    clock.time = 500;
    jest.advanceTimersByTime(500);
    expect(fn).not.toHaveBeenCalled();
  });

  it('Throttler reads the provider', () => {
    const clock = manualClock();
    const fn = jest.fn();
    const throttler = new Throttler(100, clock);
    throttler.call(fn);
    clock.time = 99;
    throttler.call(fn);
    clock.time = 100;
    throttler.call(fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('DefaultScheduler and Debouncer run within 10 ms of the clock moving, long before the delay', () => {
    const clock = manualClock();
    const scheduled = jest.fn();
    const debounced = jest.fn();
    new DefaultScheduler(clock).schedule(3_600_000, scheduled);
    new Debouncer(3_600_000, clock).call(debounced);
    jest.advanceTimersByTime(50);
    expect(scheduled).not.toHaveBeenCalled();
    clock.time = 3_600_000;
    jest.advanceTimersByTime(10);
    expect(scheduled).toHaveBeenCalledTimes(1);
    expect(debounced).toHaveBeenCalledTimes(1);
  });

});
