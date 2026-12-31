# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [3.5.7] - 2026-12-31

### Changed
- Requires Foundation 3.5.7.
- Minimum Node.js raised to 22.13.

### Added
- `CoreError`: errors thrown by Core are now also Foundation `SyzygyError`s (codes `type_mismatch`, `not_registered`, `circular_dependency`, `disposed`). They are still `Error`s with the same messages
- `DefaultScheduler` accepts a Foundation `TimeProvider`; `Debouncer` accepts one instead of a scheduler and `Throttler` instead of its clock function. With your own clock, moving it forward runs what is due within about 10 ms

### Fixed
- `DeepLinkParser.parse` no longer takes quadratic time on a URL with a line break in its path

## [3.5.0] - 2026-12-25

### Added
- `createEventChannel<T>(name)` and `EventChannel<T>` for typed publish/subscribe
- `DeepLinkParser` option `ignoredHosts` (`DeepLinkParserOptions`)
- `SYZYGY_CORE_VERSION`
- `AppLifecycleTracker` accepts an initial state; `Logger` accepts a `TimeProvider`

### Changed
- Deep links, DI lifetimes, throttling, validators, config defaults and logging behave as listed under "Migration from 3.0.0"
- Foundation dependency is now `^3.5.0`

### Fixed
- DI: a child container no longer leaks its overrides into a parent singleton; re-registering drops cached scoped instances; a rejected async factory is no longer cached
- EventBus: no delivery after `cancel()` or `dispose()`; a repeated `cancel()` no longer removes other subscribers; subscribing the same function twice gives two subscriptions; rejected async handlers are reported
- StateStore: a dispatch from inside a listener no longer delivers states out of order or twice; a throwing listener no longer stops the others
- Throttler no longer runs a dropped call later
- DeepLinkParser percent-decodes segments
- `RegexValidator` with a `g` or `y` flag no longer alternates between results
- Config and feature flags with a null or undefined default accept values
- Unknown `AppState` change values are ignored instead of being treated as Active

### Migration from 3.0.0
- **Deep links:** http/https hosts are now dropped, so patterns for web links must not include the host. A custom-scheme host is still the first path segment (`myapp://host/user/42` matches `/host/user/:id`); pass it in `ignoredHosts` to leave it out. Parameters are now percent-decoded.
- **DI:** singletons are built with the container that registered them, not the one that resolves them. Use a scoped lifetime for dependencies that children override.
- **EventBus:** events already published are not delivered to a subscription cancelled before they run. With no `onHandlerError`, errors are logged through `ConsoleLogDestination`.
- **StateStore:** a dispatch made inside a listener is delivered after the current notification; listeners added during a notification start with the next dispatch.
- **Throttler:** the constructor is now `(intervalMs, clock?)`; the `scheduler` parameter and `cancel()` are removed, as nothing is ever pending.
- **Config:** `new ConfigRegistry()` now defaults to `production` (was `debug`). Arrays and objects are different types.
- **Logging:** `LogDestination.write()` always receives a timestamp, and `ConsoleLogDestination.write()` requires one.
- **Validation:** `RegexValidator` must match the whole value and ignores `g`, `y` and `m`; length validators count code points; `EmailValidator` rejects more than 254 characters in every mode.

## [3.0.0] - 2026-10-05

### Changed
- CI migrated from inline workflow to Syzygy-Hub reusable workflow (`rn-ci.yml`)
- Foundation dependency constraint updated to `>=3.0.0`

### Fixed
- Logger verbose TODO comments re-tagged to `TODO(Foundation-future)`
- npm publish packaging fixed — `files` field added to package.json
- Internal `LogLevel` enum removed — `LogDestination` now uses Foundation's `LogLevel` directly
- React ESLint plugins removed from devDependencies
- tsconfig updated to exclude tests from dist output
- release.yml Node version and invalid input corrected

---

## [1.2.0] - 2026-09-18

### Changed
- `LogLevel` now re-exported from Foundation — local duplicate removed
- Foundation dependency updated to ^1.2.0
- Added missing ESLint devDependencies for org config compatibility
- Concurrency tests added for Logger and StorageProvider

## [1.1.0] - 2026-09-11

### Fixed

- **FIX 7** — `LogDestination.write()` now accepts optional `timestamp` and `error` params; `ConsoleLogDestination` prints timestamp prefix and error stack when present; `Logger.log(LogEntry)` forwards `entry.timestamp` and `entry.error`; removed stale duplicate JSDoc block before `log()` overloads
- **FIX 8** — Added test coverage for `log(LogEntry)` Foundation path: all 5 Foundation log levels, metadata forwarding, timestamp forwarding, error forwarding, and `error()`/`critical()` convenience method Error params
- **FIX 9** — `Throttler` now accepts an injectable `clock: () => number` parameter (defaults to `Date.now`) for deterministic testing; added post-cooldown execution test
- **FIX 11** — `EventBus.publish()` now wraps each handler in `queueMicrotask()` so handlers execute asynchronously and errors in one handler do not prevent others from running; each handler invocation is guarded with try/catch
- **FIX 13** — `DeepLinkParser.parse()` strips query strings and URL fragments before pattern matching; tests added for `?query`, `#fragment`, and combined forms
- **FIX 14** — `Router.popToRoot()` now runs the guard chain before executing; guard blocks popToRoot test added
- **FIX 16** — Added JSDoc documenting scoped-through-parent behavior on `Container`; tests for two child containers getting independent scoped instances and scoped-through-parent caching
- **FIX 17** — Added `dispose()` to `EventBus`, `StateStore`, and `Container`; dispose clears state and throws on further use; tests verify cleanup and post-dispose errors
- **FIX 20** — `EmailValidator` JSDoc documents heuristic pattern and non-RFC-5321-compliance
- **FIX 22** — `InMemoryFeatureFlagProvider` and `ConfigRegistry` replace unchecked `as T` casts with type-guard checks that throw a descriptive error on type mismatch
- **FIX 24** — `AppLifecycleTracker.fromAppState()` factory method wires to React Native `AppState.addEventListener`; JSDoc examples added; README updated with "Wiring to React Native AppState" section

## [1.0.0] - 2026-09-05

### Added

- DI container with singleton, transient, and scoped lifetimes
- Reactive state stores with reducers and selectors
- Typed event bus with scoped subscriptions and async dispatch
- Logger with log levels, formatters, and pluggable destinations
- Feature flag provider with evaluation rules, local overrides, and A/B variants
- Navigation router with deep link parsing and route guards
- Composable validation pipeline with built-in rules
- Configuration registry with environment-based switching
- App lifecycle tracker with lifecycle-aware scoping
- Scheduling utilities — debounce, throttle, delayed execution, cancellable timers

[Unreleased]: https://github.com/Syzygy-Hub/syzygy-core-rn/compare/3.5.7...HEAD
[3.5.7]: https://github.com/Syzygy-Hub/syzygy-core-rn/compare/3.5.0...3.5.7
[3.5.0]: https://github.com/Syzygy-Hub/syzygy-core-rn/compare/3.0.0...3.5.0
[3.0.0]: https://github.com/Syzygy-Hub/syzygy-core-rn/compare/1.2.0...3.0.0
[1.2.0]: https://github.com/Syzygy-Hub/syzygy-core-rn/compare/1.1.0...1.2.0
[1.1.0]: https://github.com/Syzygy-Hub/syzygy-core-rn/compare/1.0.0...1.1.0
[1.0.0]: https://github.com/Syzygy-Hub/syzygy-core-rn/releases/tag/1.0.0
