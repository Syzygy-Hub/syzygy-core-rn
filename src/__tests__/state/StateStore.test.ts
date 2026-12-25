import { StateStore } from '../../state/StateStore';

interface CounterState {
  count: number;
  label: string;
}
type CounterAction = { type: 'inc' } | { type: 'dec' } | { type: 'setLabel'; label: string };

const reducer = (state: CounterState, action: CounterAction): CounterState => {
  switch (action.type) {
    case 'inc':
      return { ...state, count: state.count + 1 };
    case 'dec':
      return { ...state, count: state.count - 1 };
    case 'setLabel':
      return { ...state, label: action.label };
  }
};

describe('StateStore', () => {
  it('should hold initial state and dispatch actions', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    store.dispatch({ type: 'inc' });
    store.dispatch({ type: 'inc' });
    expect(store.state.count).toBe(2);
  });

  it('should notify subscribers on dispatch', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    const states: number[] = [];
    store.subscribe((s) => states.push(s.count));
    store.dispatch({ type: 'inc' });
    store.dispatch({ type: 'dec' });
    expect(states).toEqual([1, 0]);
  });

  it('should unsubscribe correctly', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    const states: number[] = [];
    const unsub = store.subscribe((s) => states.push(s.count));
    store.dispatch({ type: 'inc' });
    unsub();
    store.dispatch({ type: 'inc' });
    expect(states).toEqual([1]);
  });

  it('should select and only fire on selected value change', () => {
    const store = new StateStore({ count: 0, label: 'hello' }, reducer);
    const counts: number[] = [];
    store.select((s) => s.count).subscribe((c) => counts.push(c));
    store.dispatch({ type: 'setLabel', label: 'world' }); // count unchanged
    store.dispatch({ type: 'inc' }); // count changes
    expect(counts).toEqual([1]);
  });

  // FIX 17 — dispose tests
  it('dispose() should prevent further dispatch', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    store.dispose();
    expect(() => store.dispatch({ type: 'inc' })).toThrow('StateStore has been disposed');
  });

  it('dispose() should prevent further subscribe', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    store.dispose();
    expect(() => store.subscribe(() => {})).toThrow('StateStore has been disposed');
  });

  it('dispose() during a notification stops further delivery', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    const listener = jest.fn();
    store.subscribe(() => store.dispose());
    store.subscribe(listener);
    store.dispatch({ type: 'inc' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('delivers states in order when a listener dispatches', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    const seen: number[] = [];
    store.subscribe((s) => {
      if (s.count === 1) store.dispatch({ type: 'inc' });
    });
    store.subscribe((s) => seen.push(s.count));
    store.dispatch({ type: 'inc' });
    expect(seen).toEqual([1, 2]);
  });

  it('keeps notifying after a listener throws, then rethrows', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    const listener = jest.fn();
    store.subscribe(() => {
      throw new Error('listener failed');
    });
    store.subscribe(listener);
    expect(() => store.dispatch({ type: 'inc' })).toThrow('listener failed');
    expect(() => store.dispatch({ type: 'inc' })).toThrow('listener failed');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('select() does not emit an unchanged NaN value', () => {
    const store = new StateStore({ count: 0, label: '' }, reducer);
    const listener = jest.fn();
    store.select(() => NaN).subscribe(listener);
    store.dispatch({ type: 'inc' });
    expect(listener).not.toHaveBeenCalled();
  });
});
