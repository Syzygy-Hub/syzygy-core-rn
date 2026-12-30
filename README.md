[![React Native](https://img.shields.io/badge/RN-TypeScript-7F77DD?style=flat)](https://reactnative.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?logo=typescript&logoColor=white&style=flat)](https://www.typescriptlang.org/) [![CI](https://img.shields.io/github/actions/workflow/status/Syzygy-Hub/syzygy-core-rn/ci.yml?label=ci&style=flat)](https://github.com/Syzygy-Hub/syzygy-core-rn/actions/workflows/ci.yml) [![npm](https://img.shields.io/badge/version-3.5.7-D85A30?style=flat)](https://www.npmjs.com/package/syzygy-core-rn) [![License](https://img.shields.io/badge/License-MIT-green?style=flat)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Syzygy-Hub/.github/main/brand/assets/banners/syzygy-banner-dark-1200.png">
  <img src="https://raw.githubusercontent.com/Syzygy-Hub/.github/main/brand/assets/banners/syzygy-banner-light-1200.png" alt="Syzygy" width="600">
</picture>

# syzygy-core-rn

Core infrastructure modules for the Syzygy React Native ecosystem — dependency injection, state management, event bus, logging, feature flags, navigation, validation, configuration, app lifecycle, and scheduling.

## About

syzygy-core-rn is the infrastructure layer for Syzygy React Native apps: dependency injection, state, events, logging, feature flags, navigation, validation, configuration, lifecycle tracking and scheduling. It builds on Foundation's contracts and depends on no other Syzygy layer. Use the modules you need; each one is plain in-memory code that you can construct and test on its own.

### Ecosystem

Part of the Syzygy cross-platform mobile ecosystem. See the [ecosystem architecture](https://github.com/Syzygy-Hub/.github/blob/main/engineering/architecture/syzygy-ecosystem.md).

## Platforms

| Platform | Min Version | Package Manager | Status |
|---|---|---|---|
| React Native | Any (plain TypeScript) | npm | ✅ Supported |

## Requirements

- Node.js 22.13+
- TypeScript 5.4+

### Dependencies

| Package | Version | Purpose |
|---|---|---|
| [syzygy-foundation-rn](https://github.com/Syzygy-Hub/syzygy-foundation-rn) | ^3.5.0 | Foundation contracts, primitives, and shared types |

## Installation

```bash
npm install syzygy-core-rn
```

## Architecture

**Module structure:**

- `index.ts` — the single entry point; a folder per module

**Depends on:** syzygy-foundation-rn

**Used by:** apps, such as syzygy-base-rn

## Modules

| Module | Description |
|---|---|
| **DI** | Container with singleton, transient and scoped lifetimes, child containers and cycle detection |
| **State** | Reducer-driven state store with subscriptions and selectors |
| **EventBus** | Publish/subscribe with typed channels and asynchronous, ordered delivery |
| **Logging** | Log levels, timestamped entries and pluggable destinations |
| **FeatureFlags** | Typed flags with in-memory values and local overrides |
| **Navigation** | Navigation stack with route guards, and a deep link parser |
| **Validation** | Built-in validators and a short-circuit or collect-all pipeline |
| **Configuration** | In-memory, per-environment typed config (default: production) |
| **Lifecycle** | Foreground/background state tracking and observers |
| **Scheduling** | Debounce, throttle and cancellable delayed tasks |

### Errors

Errors thrown by Core are `CoreError`s: ordinary `Error`s that are also Foundation `SyzygyError`s, with the code `type_mismatch`, `not_registered`, `circular_dependency` or `disposed`.

### Clock

`Logger`, `DefaultScheduler`, `Debouncer` and `Throttler` accept a Foundation `TimeProvider` (default: the system clock). With your own clock, moving it forward runs what is due within about 10 ms of real time. A `Throttler` call runs when the interval has passed on the clock since the last run, or the clock has moved back.

### After dispose

`EventBus` (`publish`, `subscribe`), `StateStore` (`dispatch`, `subscribe`) and `Container` (`register`, `resolve`) throw a `CoreError` with the code `disposed`.

## Usage

### Dependency injection

```typescript
import { Container, Lifetime } from 'syzygy-core-rn';

const container = new Container();
container.register('apiUrl', Lifetime.Singleton, () => 'https://api.example.com');
container.register('client', Lifetime.Scoped, (c) => ({ url: c.resolve<string>('apiUrl') }));

const screenScope = container.createChildContainer();
const client = screenScope.resolve<{ url: string }>('client');
```

A singleton is built with the container that registered it. A scoped dependency gets one instance in each container that resolves it. Registering a key again replaces it and drops the cached instance.

### State

```typescript
import { StateStore } from 'syzygy-core-rn';

const counter = new StateStore(0, (count: number, step: number) => count + step);
const unsubscribe = counter.select((count) => count > 0).subscribe((positive) => positive);
counter.dispatch(1);
unsubscribe();
```

### Event bus

```typescript
import { createEventChannel, EventBus } from 'syzygy-core-rn';

const login = createEventChannel<{ userId: string }>('user:login');
const bus = new EventBus({ onHandlerError: (error) => error });
const token = bus.subscribe(login, (event) => event.userId);
bus.publish(login, { userId: '42' });
token.cancel(); // nothing is delivered after this, not even the event above
```

### Logging

```typescript
import { ConsoleLogDestination, Logger, LogLevel } from 'syzygy-core-rn';

const logger = new Logger();
logger.addDestination(new ConsoleLogDestination(), LogLevel.Info);
logger.info('Server started', { port: '3000' });
```

### Navigation and deep links

```typescript
import { DeepLinkParser, Router } from 'syzygy-core-rn';

const router = new Router();
router.addGuard({ canNavigate: (to) => to.path !== '/admin' });

const links = new DeepLinkParser({ ignoredHosts: ['app'] });
links.register('/user/:id', (parameters) => ({ path: '/user', parameters }));

const route = links.parse('myapp://app/user/42'); // parameters: { id: '42' }
if (route) {
  router.push(route);
}
```

With a custom scheme the host is the first path segment (`myapp://host/user/42` matches `/host/user/:id`) unless it is in `ignoredHosts`. With http and https the host is dropped. Query, fragment and trailing slash are dropped, and each segment is percent-decoded.

### Validation

```typescript
import {
  EmailValidator,
  MaxLengthValidator,
  RegexValidator,
  ValidationMode,
  ValidationPipeline,
} from 'syzygy-core-rn';

const username = new ValidationPipeline<string>(ValidationMode.CollectAll)
  .add(new MaxLengthValidator(20))
  .add(new RegexValidator(/[a-z0-9_]+/, 'Use letters, digits or _'));

const nameResult = username.validate('ada_1');
const emailResult = new EmailValidator().validate('ada@example.com');
```

### Configuration and feature flags

```typescript
import {
  ConfigKey,
  ConfigRegistry,
  FeatureFlag,
  InMemoryFeatureFlagProvider,
  SyzygyEnvironment,
} from 'syzygy-core-rn';

const apiUrl: ConfigKey<string> = { name: 'apiUrl', defaultValue: 'https://api.example.com' };
const config = new ConfigRegistry(SyzygyEnvironment.debug);
config.setForEnvironment(apiUrl, 'http://localhost:3000', SyzygyEnvironment.debug);
const url = config.get(apiUrl);

const darkMode: FeatureFlag<boolean> = { key: 'dark_mode', defaultValue: false };
const flags = new InMemoryFeatureFlagProvider();
flags.setOverride(darkMode, true);
const dark = flags.value(darkMode);
```

### Scheduling

```typescript
import { Debouncer, Throttler } from 'syzygy-core-rn';

const debouncer = new Debouncer(300);
debouncer.call(() => 'search');
debouncer.cancel();

const throttler = new Throttler(1000);
throttler.call(() => 'runs');
throttler.call(() => 'dropped');
```

## Platform Notes

- The package is plain TypeScript with no native code
- `AppLifecycleTracker` does not listen by itself; wire it to `AppState`

### Wiring to React Native AppState

Use `AppLifecycleTracker.fromAppState(AppState)` to wire the tracker directly to React Native's `AppState`, so lifecycle transitions are forwarded automatically.

```typescript
import { AppState } from 'react-native';
import { AppLifecycleTracker } from 'syzygy-core-rn';

const { tracker, remove } = AppLifecycleTracker.fromAppState(AppState);

tracker.addObserver({
  onLifecycleChange: (state) => {
    console.log('App lifecycle changed to:', state);
  },
});

// When the component unmounts, stop listening:
remove();
```

The factory seeds the tracker with the current `AppState.currentState` value (Active when it cannot be read) and subscribes to future changes via `AppState.addEventListener('change', ...)`. Call `remove()` to unsubscribe and avoid memory leaks.

## Contributing

Contributions are welcome. Please follow the [Syzygy engineering standards](https://github.com/Syzygy-Hub/.github/tree/main/engineering/standards) when submitting pull requests.

## Releases

Releases follow a tag-based flow:

1. Create a `release/X.X.X` branch
2. Bump the version in `syzygy.yml`, `package.json`, `package-lock.json`, `src/version.ts` and the README badge, and update `CHANGELOG.md`
3. Open a PR to `main` and wait for CI to pass
4. Merge the PR
5. Push the tag: `git tag X.X.X` and `git push origin X.X.X`
6. CI validates the tag, publishes to npm and creates the GitHub Release.

See the [Syzygy Release Standard](https://github.com/Syzygy-Hub/.github/blob/main/engineering/standards/release-standard.md).

## License

MIT, [Ayush Kumar Sethi](https://github.com/aks5686). See [LICENSE](LICENSE).
