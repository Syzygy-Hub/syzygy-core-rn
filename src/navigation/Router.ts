/**
 * Stack-based navigation router with guards and deep link parsing.
 */

/** A navigation route with path and parameters. */
export interface Route {
  /** The route path (e.g. "/home/profile"). */
  readonly path: string;
  /** Key-value parameters extracted from the route. */
  readonly parameters: Record<string, string>;
}

/** Guard that can block navigation to a route. */
export interface RouteGuard {
  /** Return true to allow navigation, false to block it. */
  canNavigate(to: Route): boolean;
}

/**
 * Stack-based router with guard support.
 *
 * @example
 * ```typescript
 * const router = new Router();
 * router.push({ path: '/home', parameters: {} });
 * router.push({ path: '/profile', parameters: { id: '42' } });
 * router.pop(); // returns the profile route
 * ```
 */
export class Router {
  private stack: Route[] = [];
  private guards: RouteGuard[] = [];

  /** The currently active route, or undefined if the stack is empty. */
  get currentRoute(): Route | undefined {
    return this.stack.length > 0 ? this.stack[this.stack.length - 1] : undefined;
  }

  /** The number of routes on the navigation stack. */
  get stackDepth(): number {
    return this.stack.length;
  }

  /**
   * Push a route onto the stack.
   * @param route - The route to navigate to.
   * @returns true if navigation was allowed, false if a guard blocked it.
   */
  push(route: Route): boolean {
    if (!this.canNavigate(route)) {
      return false;
    }
    this.stack.push(route);
    return true;
  }

  /**
   * Pop the top route off the stack.
   * @returns The popped route, or undefined if the stack was empty.
   */
  pop(): Route | undefined {
    return this.stack.pop();
  }

  /**
   * Pop all routes except the root, leaving only the first route on the stack.
   * Aborts if a guard returns false for the root route.
   * @returns true if popToRoot was allowed, false if a guard blocked it.
   */
  popToRoot(): boolean {
    const root = this.stack[0];
    if (root === undefined) {
      return true;
    }
    if (!this.canNavigate(root)) {
      return false;
    }
    if (this.stack.length > 1) {
      this.stack.splice(1);
    }
    return true;
  }

  /**
   * Replace the current top of the stack with a new route.
   * @param route - The replacement route.
   * @returns true if navigation was allowed, false if a guard blocked it.
   */
  replace(route: Route): boolean {
    if (!this.canNavigate(route)) {
      return false;
    }
    if (this.stack.length > 0) {
      this.stack[this.stack.length - 1] = route;
    } else {
      this.stack.push(route);
    }
    return true;
  }

  /**
   * Add a navigation guard.
   * @param guard - The guard to add.
   */
  addGuard(guard: RouteGuard): void {
    this.guards.push(guard);
  }

  private canNavigate(route: Route): boolean {
    return this.guards.every((g) => g.canNavigate(route));
  }
}

interface DeepLinkEntry {
  segments: string[];
  routeFactory: (params: Record<string, string>) => Route;
}

/** Options for {@link DeepLinkParser}. */
export interface DeepLinkParserOptions {
  /** Custom-scheme hosts to leave out of the path (http/https hosts are always dropped). */
  readonly ignoredHosts?: readonly string[];
}

// Nothing follows the authority group, so matching never backtracks (linear time).
const URL_WITH_AUTHORITY = /^([a-z][a-z0-9+.-]*):\/\/([^/]*)/i;
// A URL whose path holds one of these is not read as having an authority.
const LINE_BREAK = /[\n\r\u2028\u2029]/;

/**
 * Deep link URL parser that matches patterns and extracts parameters.
 *
 * - With a custom scheme the host is the first path segment:
 *   `myapp://host/user/42` matches `/host/user/:id`, unless `host` is ignored.
 * - With http and https the host is dropped.
 * - Query, fragment and empty segments (such as a trailing slash) are dropped.
 * - Each segment is percent-decoded after splitting.
 *
 * @example
 * ```typescript
 * const parser = new DeepLinkParser({ ignoredHosts: ['app'] });
 * parser.register('/user/:id', (params) => ({ path: '/user', parameters: params }));
 * parser.parse('myapp://app/user/42'); // { path: '/user', parameters: { id: '42' } }
 * ```
 */
export class DeepLinkParser {
  private entries: DeepLinkEntry[] = [];
  private readonly ignoredHosts: ReadonlySet<string>;

  constructor(options: DeepLinkParserOptions = {}) {
    this.ignoredHosts = new Set(options.ignoredHosts);
  }

  /**
   * Register a URL pattern with parameter placeholders (e.g. "/user/:id").
   * @param pattern - The URL pattern. Segments starting with ":" are parameters.
   * @param routeFactory - Factory that creates a Route from extracted parameters.
   */
  register(pattern: string, routeFactory: (params: Record<string, string>) => Route): void {
    this.entries.push({ segments: splitPath(pattern), routeFactory });
  }

  /**
   * Parse a URL and return a matching route, or undefined if no pattern matches.
   * @param url - The URL to parse (e.g. "myapp://host/user/42" or "/user/42").
   */
  parse(url: string): Route | undefined {
    const urlSegments = this.segmentsOf(url);

    for (const entry of this.entries) {
      if (entry.segments.length !== urlSegments.length) {
        continue;
      }
      const params: Record<string, string> = {};
      let matched = true;
      for (let i = 0; i < entry.segments.length; i++) {
        if (entry.segments[i].startsWith(':')) {
          params[entry.segments[i].substring(1)] = urlSegments[i];
        } else if (entry.segments[i] !== urlSegments[i]) {
          matched = false;
          break;
        }
      }
      if (matched) {
        return entry.routeFactory(params);
      }
    }
    return undefined;
  }

  private segmentsOf(url: string): string[] {
    const withoutQuery = url.split(/[?#]/, 1)[0];
    const match = URL_WITH_AUTHORITY.exec(withoutQuery);
    const path = match ? withoutQuery.slice(match[0].length) : '';
    if (!match || LINE_BREAK.test(path)) {
      return splitPath(withoutQuery).map(decodeSegment);
    }
    const [, scheme, authority] = match;
    const segments = splitPath(path).map(decodeSegment);
    const host = decodeSegment(authority);
    const isWeb = /^https?$/i.test(scheme);
    if (!isWeb && host !== '' && !this.ignoredHosts.has(host)) {
      segments.unshift(host);
    }
    return segments;
  }
}

function splitPath(path: string): string[] {
  return path.split('/').filter((s) => s.length > 0);
}

/** Percent-decode a segment; a malformed escape leaves the segment as written. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
