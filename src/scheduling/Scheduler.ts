/**
 * Task scheduling utilities: delayed execution, debouncing, and throttling.
 */

import { SystemTimeProvider, SyzygyTimestamp, TimeProvider } from 'syzygy-foundation-rn';

/** A scheduled task that can be cancelled. */
export interface CancellableTask {
  /** Cancel the scheduled task. */
  cancel(): void;
  /** Whether the task has been cancelled. */
  readonly isCancelled: boolean;
}

/** Protocol for scheduling delayed actions. */
export interface SchedulerProtocol {
  /**
   * Schedule an action to run after a delay.
   * @param delayMs - Delay in milliseconds.
   * @param action - The action to execute.
   * @returns A cancellable task handle.
   */
  schedule(delayMs: number, action: () => void): CancellableTask;
}

/** How often an app-supplied clock is read while an action is waiting. */
const CLOCK_POLL_MS = 10;

/**
 * Default scheduler implementation using setTimeout/clearTimeout.
 *
 * With a time provider the delay is measured on that clock: the clock is read
 * about every 10 ms, so moving it forward runs what is due, and an action never
 * runs before the clock says the delay has passed. Without one, a single timer
 * is used.
 */
export class DefaultScheduler implements SchedulerProtocol {
  private readonly timeProvider: TimeProvider;
  private readonly usesSystemClock: boolean;

  /** @param timeProvider - Clock that delays are measured on (default: the system clock). */
  constructor(timeProvider?: TimeProvider) {
    this.usesSystemClock = timeProvider === undefined;
    this.timeProvider = timeProvider ?? new SystemTimeProvider();
  }

  /** Schedule an action using setTimeout. */
  schedule(delayMs: number, action: () => void): CancellableTask {
    let cancelled = false;
    let id: ReturnType<typeof setTimeout>;
    const start: SyzygyTimestamp = this.timeProvider.now();
    const arm = (waitMs: number): void => {
      id = setTimeout(() => {
        if (cancelled) {
          return;
        }
        // setTimeout is trusted for the system clock, which can be changed by the user.
        const remaining = this.usesSystemClock
          ? 0
          : delayMs - this.timeProvider.since(start).milliseconds;
        if (remaining > 0) {
          arm(Math.min(remaining, CLOCK_POLL_MS));
        } else {
          action();
        }
      }, waitMs);
    };
    arm(this.usesSystemClock ? delayMs : Math.max(0, Math.min(delayMs, CLOCK_POLL_MS)));

    return {
      cancel(): void {
        cancelled = true;
        clearTimeout(id);
      },
      get isCancelled(): boolean {
        return cancelled;
      },
    };
  }
}

/**
 * Debouncer that delays execution until a quiet period elapses.
 *
 * Each call to {@link call} resets the timer. The action only fires
 * after no calls have been made for the configured delay.
 *
 * @example
 * ```typescript
 * const debouncer = new Debouncer(300);
 * inputField.onInput(() => debouncer.call(() => search(inputField.value)));
 * ```
 */
export class Debouncer {
  private delayMs: number;
  private scheduler: SchedulerProtocol;
  private pending: CancellableTask | undefined;

  /**
   * @param delayMs - The quiet period.
   * @param scheduler - What runs the delayed action (default: a `DefaultScheduler`).
   */
  constructor(delayMs: number, scheduler?: SchedulerProtocol);
  /**
   * @param delayMs - The quiet period.
   * @param timeProvider - A Foundation `TimeProvider` the quiet period is measured on.
   */
  constructor(delayMs: number, timeProvider: TimeProvider);
  constructor(delayMs: number, source?: SchedulerProtocol | TimeProvider) {
    this.delayMs = delayMs;
    this.scheduler =
      source !== undefined && 'schedule' in source ? source : new DefaultScheduler(source);
  }

  /**
   * Schedule an action, cancelling any previously pending action.
   * @param action - The action to debounce.
   */
  call(action: () => void): void {
    this.pending?.cancel();
    this.pending = this.scheduler.schedule(this.delayMs, action);
  }

  /** Cancel any pending action. */
  cancel(): void {
    this.pending?.cancel();
    this.pending = undefined;
  }
}

/**
 * Throttler that limits execution to at most once per interval.
 *
 * The first call runs immediately. Calls made within the interval are dropped:
 * they are never queued or run later.
 *
 * @example
 * ```typescript
 * const throttler = new Throttler(1000);
 * throttler.call(() => submit()); // runs
 * throttler.call(() => submit()); // dropped
 * ```
 */
export class Throttler {
  private readonly intervalMs: number;
  private readonly clock: () => number;
  private lastExecution: number | undefined;

  /**
   * @param intervalMs - Minimum time between two runs.
   * @param clock - A function returning milliseconds (default: `Date.now`).
   */
  constructor(intervalMs: number, clock?: () => number);
  /**
   * @param intervalMs - Minimum time between two runs.
   * @param timeProvider - A Foundation `TimeProvider` to read the time from.
   */
  constructor(intervalMs: number, timeProvider: TimeProvider);
  constructor(intervalMs: number, clock: (() => number) | TimeProvider = Date.now) {
    this.intervalMs = intervalMs;
    this.clock =
      typeof clock === 'function' ? clock : (): number => clock.now().millisecondsSinceEpoch;
  }

  /**
   * Run the action now if the interval has elapsed, otherwise drop it.
   * @param action - The action to throttle.
   */
  call(action: () => void): void {
    const now = this.clock();
    const last = this.lastExecution;
    // A clock that moved backwards must not block calls until it catches up.
    if (last !== undefined && now >= last && now - last < this.intervalMs) {
      return;
    }
    this.lastExecution = now;
    action();
  }
}
