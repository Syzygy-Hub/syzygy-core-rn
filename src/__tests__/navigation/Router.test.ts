import { Router, DeepLinkParser } from '../../navigation/Router';

describe('Router', () => {
  it('should push and pop routes', () => {
    const router = new Router();
    router.push({ path: '/home', parameters: {} });
    router.push({ path: '/profile', parameters: { id: '1' } });
    expect(router.stackDepth).toBe(2);
    expect(router.currentRoute?.path).toBe('/profile');
    const popped = router.pop();
    expect(popped?.path).toBe('/profile');
    expect(router.currentRoute?.path).toBe('/home');
  });

  it('should replace the current route', () => {
    const router = new Router();
    router.push({ path: '/a', parameters: {} });
    router.replace({ path: '/b', parameters: {} });
    expect(router.stackDepth).toBe(1);
    expect(router.currentRoute?.path).toBe('/b');
  });

  it('should block navigation via guards', () => {
    const router = new Router();
    router.addGuard({ canNavigate: (to) => to.path !== '/admin' });
    expect(router.push({ path: '/admin', parameters: {} })).toBe(false);
    expect(router.push({ path: '/home', parameters: {} })).toBe(true);
    expect(router.stackDepth).toBe(1);
  });

  it('should popToRoot', () => {
    const router = new Router();
    router.push({ path: '/a', parameters: {} });
    router.push({ path: '/b', parameters: {} });
    router.push({ path: '/c', parameters: {} });
    router.popToRoot();
    expect(router.stackDepth).toBe(1);
    expect(router.currentRoute?.path).toBe('/a');
  });

  // FIX 14 — guard blocks popToRoot
  it('should block popToRoot when a guard rejects the root route', () => {
    const router = new Router();
    router.push({ path: '/root', parameters: {} });
    router.push({ path: '/child', parameters: {} });
    router.addGuard({ canNavigate: (to) => to.path !== '/root' });
    const result = router.popToRoot();
    expect(result).toBe(false);
    // Stack should be unchanged
    expect(router.stackDepth).toBe(2);
  });

  it('replace() on an empty stack pushes and returns true', () => {
    const router = new Router();
    expect(router.replace({ path: '/x', parameters: {} })).toBe(true);
    expect(router.stackDepth).toBe(1);
    expect(router.currentRoute?.path).toBe('/x');
  });

  it('lets a guard read and navigate the router re-entrantly', () => {
    const router = new Router();
    const depths: number[] = [];
    router.addGuard({
      canNavigate: (to) => {
        depths.push(router.stackDepth);
        if (to.path === '/private') {
          router.push({ path: '/login', parameters: {} });
          return false;
        }
        return true;
      },
    });
    expect(router.push({ path: '/private', parameters: {} })).toBe(false);
    expect(router.currentRoute?.path).toBe('/login');
    expect(router.stackDepth).toBe(1);
    expect(depths).toEqual([0, 0]);
  });
});

describe('DeepLinkParser', () => {
  it('should parse URLs with parameters', () => {
    const parser = new DeepLinkParser();
    parser.register('/user/:id/post/:postId', (params) => ({
      path: '/user/post',
      parameters: params,
    }));
    const route = parser.parse('myapp://user/42/post/99');
    expect(route).toBeDefined();
    expect(route!.parameters).toEqual({ id: '42', postId: '99' });
  });

  it('should return undefined for non-matching URLs', () => {
    const parser = new DeepLinkParser();
    parser.register('/user/:id', (params) => ({ path: '/user', parameters: params }));
    expect(parser.parse('myapp://settings')).toBeUndefined();
  });

  // FIX 13 — query string and fragment stripping
  it('should match URL with query string (?key=value)', () => {
    const parser = new DeepLinkParser();
    parser.register('/user/:id', (params) => ({ path: '/user', parameters: params }));
    const route = parser.parse('myapp://user/42?ref=home&tab=2');
    expect(route).toBeDefined();
    expect(route!.parameters).toEqual({ id: '42' });
  });

  it('should match URL with fragment (#section)', () => {
    const parser = new DeepLinkParser();
    parser.register('/user/:id', (params) => ({ path: '/user', parameters: params }));
    const route = parser.parse('myapp://user/42#profile');
    expect(route).toBeDefined();
    expect(route!.parameters).toEqual({ id: '42' });
  });

  it('should match URL with both query string and fragment', () => {
    const parser = new DeepLinkParser();
    parser.register('/user/:id', (params) => ({ path: '/user', parameters: params }));
    const route = parser.parse('myapp://user/42?ref=home#top');
    expect(route).toBeDefined();
    expect(route!.parameters).toEqual({ id: '42' });
  });

  const userParser = (pattern: string, ignoredHosts?: string[]): DeepLinkParser => {
    const parser = new DeepLinkParser({ ignoredHosts });
    parser.register(pattern, (params) => ({ path: '/user', parameters: params }));
    return parser;
  };

  it.each([
    ['https://ex.com/user/42?ref=x#a', '42'],
    ['HTTP://ex.com/user/42', '42'],
    ['/user/42?ref=x', '42'],
    ['/user/42/', '42'],
    ['/user/42?next=myapp://x', '42'],
    ['/user/a%20b', 'a b'],
    ['/user/a%2Fb', 'a/b'],
    ['/user/100%', '100%'],
    ['myapp://user/42', '42'],
  ])('parses %s', (url, id) => {
    expect(userParser('/user/:id').parse(url)?.parameters).toEqual({ id });
  });

  it.each(['/other', 'myapp://host/user/42', 'https://user/42'])('does not match %s', (url) => {
    expect(userParser('/user/:id').parse(url)).toBeUndefined();
  });

  it('treats a custom-scheme authority as the first segment', () => {
    expect(userParser('/host/user/:id').parse('myapp://host/user/42')?.parameters).toEqual({
      id: '42',
    });
  });

  it('leaves ignored hosts out of the path', () => {
    const parser = userParser('/user/:id', ['host']);
    expect(parser.parse('myapp://host/user/42')?.parameters).toEqual({ id: '42' });
    expect(parser.parse('myapp:///user/7')?.parameters).toEqual({ id: '7' });
  });
});

describe('DeepLinkParser on adversarial input', () => {
  const n = 100_000;
  const inputs: [string, string][] = [
    ['a then a line break', `myapp://${'a'.repeat(n)}\n`],
    ['a slash before the line break', `myapp://${'a'.repeat(n)}/\n`],
    ['many slashes', `myapp://${'/'.repeat(n)}a\n`],
    ['many question marks', `myapp://${'?'.repeat(n)}a\n`],
    ['many hashes', `myapp://${'#'.repeat(n)}a\n`],
    ['many short segments', `myapp://${'a/'.repeat(n)}\n?#`],
  ];

  it.each(inputs)('parses %s in under one second', (_name, url) => {
    const parser = new DeepLinkParser();
    parser.register('/a', () => ({ path: '/a', parameters: {} }));
    const started = Date.now();
    parser.parse(url);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  // Results as in 3.5.0.
  it.each([
    ['myapp://host\n', '/:a', { a: 'host\n' }],
    ['myapp://host/x\ny', '/:a/:b/:c', { a: 'myapp:', b: 'host', c: 'x\ny' }],
    ['myapp://ho\nst/x', '/:a/:b', { a: 'ho\nst', b: 'x' }],
  ])('reads %j as before', (url, pattern, expected) => {
    const parser = new DeepLinkParser();
    parser.register(pattern, (parameters) => ({ path: pattern, parameters }));
    expect(parser.parse(url)?.parameters).toEqual(expected);
  });
});
