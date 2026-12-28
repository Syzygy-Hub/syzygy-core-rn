/**
 * Synchronous state management with reducer pattern.
 *
 * Provides a predictable state container inspired by Redux,
 * with selector-based subscriptions for granular updates.
 */

import { CoreError } from '../errors/CoreError';

/** Pure function that produces the next state given the current state and an action. */
export type StateReducer<S, A> = (state: S, action: A) => S;

/** Function that derives a value from the state. */
export type StateSelector<S, T> = (state: S) => T;

/** Callback invoked when the state changes. */
export type StateListener<S> = (state: S) => void;

/** Function that removes a subscription when called. */
export type Unsubscribe = () => void;

/**
 * Synchronous state store with reducer-driven updates.
 *
 * @typeParam S - The state shape.
 * @typeParam A - The action type.
 *
 * @example
 * ```typescript
 * const store = new StateStore({ count: 0 }, (state, action: 'inc' | 'dec') =>
 *   action === 'inc' ? { count: state.count + 1 } : { count: state.count - 1 }
 * );
 * store.dispatch('inc');
 * ```
 */
export class StateStore<S, A> {
  private currentState: S;
  private reducer: StateReducer<S, A>;
  private listeners = new Set<StateListener<S>>();
  private pendingNotifications: { state: S; listeners: StateListener<S>[] }[] = [];
  private notifying = false;
  private disposed = false;

  constructor(initialState: S, reducer: StateReducer<S, A>) {
    this.currentState = initialState;
    this.reducer = reducer;
  }

  /** The current state snapshot. */
  get state(): S {
    return this.currentState;
  }

  /**
   * Dispatch an action through the reducer and notify subscribers.
   * The state updates immediately. A dispatch made from inside a listener is
   * delivered after the current notification, so every listener sees states in order.
   * @param action - The action to dispatch.
   * @throws Error if the StateStore has been disposed.
   */
  dispatch(action: A): void {
    if (this.disposed) {
      throw new CoreError('disposed', 'StateStore has been disposed');
    }
    this.currentState = this.reducer(this.currentState, action);
    this.pendingNotifications.push({ state: this.currentState, listeners: [...this.listeners] });
    if (!this.notifying) {
      this.notifyPending();
    }
  }

  private notifyPending(): void {
    const errors: unknown[] = [];
    this.notifying = true;
    let next = this.pendingNotifications.shift();
    while (next) {
      for (const listener of next.listeners) {
        if (this.listeners.has(listener)) {
          try {
            listener(next.state);
          } catch (error) {
            errors.push(error);
          }
        }
      }
      next = this.pendingNotifications.shift();
    }
    this.notifying = false;
    if (errors.length > 0) {
      throw errors[0];
    }
  }

  /**
   * Subscribe to all state changes.
   * @param listener - Callback invoked with the new state after each dispatch.
   * @returns An unsubscribe function.
   * @throws Error if the StateStore has been disposed.
   */
  subscribe(listener: StateListener<S>): Unsubscribe {
    if (this.disposed) {
      throw new CoreError('disposed', 'StateStore has been disposed');
    }
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Dispose the store: clear all subscriptions and mark disposed so further
   * dispatch/subscribe throws.
   */
  dispose(): void {
    this.listeners.clear();
    this.disposed = true;
  }

  /**
   * Create a selector-based subscription that only fires when the selected value changes.
   * @param selector - Function that extracts a derived value from state.
   * @returns An object with a subscribe method for the selected value.
   */
  select<T>(selector: StateSelector<S, T>): {
    subscribe(listener: (value: T) => void): Unsubscribe;
  } {
    return {
      subscribe: (listener: (value: T) => void): Unsubscribe => {
        let previousValue = selector(this.currentState);
        return this.subscribe((state) => {
          const nextValue = selector(state);
          if (!Object.is(nextValue, previousValue)) {
            previousValue = nextValue;
            listener(nextValue);
          }
        });
      },
    };
  }
}
