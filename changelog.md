# Changelog

All notable changes to `@shoehorn-dev/addon-sdk` will be documented in this file.

The format is based on Keep a Changelog and this project follows Semantic Versioning.

## [Unreleased]

### Added

- `ctx.entities.upsertMany()`, which writes up to 100 entities in one call and lists the ones it refused. Needs Shoehorn 0.8.0.
- `ctx.state`, which keeps up to 100 small values between runs, such as how far a sync got. Needs Shoehorn 0.8.0.
- `createMockCtx()` has both, with Shoehorn's limits, a `state` option and `stateOps`.
- The README covers `limits` in the manifest, which asks for more memory, time or HTTP requests. Needs Shoehorn 0.8.0.
- Types for `atob()`, which needs Shoehorn 0.8.0, and for `console.log()` and the timers.
- `sandboxGlobals` in the testing entry point: `btoa()` and `atob()` as Shoehorn runs them, for tests in Node.
- `AddonEntityInput` and `WritableEntityType`.

### Changed

- `ctx.entities.get()` is typed as `{ entity: AddonEntity | null }`, which is what Shoehorn 0.8.0 answers. TypeScript now asks you to check for `null`, and the mock returns it instead of throwing.
- `ctx.entities.upsert()` can answer `unchanged`, in the types and in the mock.
- `upsert()` and `upsertMany()` accept only the seven types Shoehorn lets an addon write. A literal such as `type: "deployment"` no longer compiles; it was already refused when it ran.
- The mock lower-cases response header names and refuses the secret keys Shoehorn refuses.
- The README lists what each call returns and which web APIs the sandbox doesn't have.
- The README says how Shoehorn 0.8.0 paces HTTP, entity and state calls, and how to sync more than fits in one run.
- The README covers `async` handlers, handlers that return nothing, and timers, as they work from Shoehorn 0.8.0.
- `SyncResult` and the README say what makes a sync a failed one, and when Shoehorn 0.8.0 switches an addon off.
- The README says how `sync.schedule` works from Shoehorn 0.8.0: real cron in UTC, checked when you publish.
- `@shoehorn-dev/addon-sdk/frontend` isn't supported in the SDK preview: Shoehorn 0.8.0 doesn't load addon widgets and tabs. The entry point stays, so existing projects still build.
- `EntityType` now accepts k8s kinds (`deployment`, `statefulset`, `daemonset`, `cronjob`, `ingress`, `pod`) and any other platform-validated type string. Known types still autocomplete.

### Removed

- `ctx.cache`, `ctx.events`, `ctx.db`, `ctx.search`, `ctx.kv` and `ctx.notifications`, with their types, their mocks and the `adapters` option of `createMockCtx()`. Shoehorn never had them, so code that called them passed its tests and failed once published. Use `ctx.state` to keep values between runs. Take their scopes out of your manifest: Shoehorn 0.8.0 refuses a publish that asks for them.
- The README no longer lists the `full` tier. It gave an addon nothing that `scripted` doesn't.

## [0.2.0-beta.0] - 2026-04-12

### Added

- **Backend adapters** — six new optional `ctx` sub-objects, permission-gated via manifest:
  - `ctx.cache` (`AddonCache`) — Valkey/Redis ephemeral cache with TTL (get, set, delete, has).
  - `ctx.events` (`AddonEvents`) — Redpanda/Kafka event bus (publish, subscribe).
  - `ctx.db` (`AddonDb`) — PostgreSQL read-only, tenant-scoped queries with parameterized SQL.
  - `ctx.search` (`AddonSearch`) — Meilisearch full-text search with filtering and pagination.
  - `ctx.kv` (`AddonKv`) — Persistent key-value store backed by PostgreSQL JSONB (get, set, delete, list, has).
  - `ctx.notifications` (`AddonNotifications`) — Platform notification sender (send to user, broadcast to team).
- **Testing mocks** — `createMockCtx()` now includes in-memory mock implementations for all six adapters with:
  - Captured operation arrays: `cacheOps`, `eventOps`, `dbOps`, `searchOps`, `kvOps`, `notificationOps`.
  - Seed data support for `cache` and `kv` stores via `MockCtxOptions`.
  - Matcher registration: `mockDbResult()` for SQL queries, `mockSearchResult()` for search queries.
  - `reset()` and `resetAll()` extended to cover all new adapters.
- **CSS components** — expanded the `ADDON_STYLES` bundle with new `sh-*` classes:
  - Navigation: `sh-tabs`, `sh-tab`, `sh-breadcrumbs`, `sh-pagination`.
  - Feedback: `sh-alert` (info/warning/error/success), `sh-progress`.
  - Data display: `sh-avatar` (rounded-15% matching host app), `sh-kv-list`, `sh-stat`, `sh-tag`.
  - Forms: `sh-label`, `sh-select`, `sh-textarea`, `sh-checkbox`, `sh-radio`, `sh-toggle`, `sh-form-group`.
  - Overlays: `sh-overlay`, `sh-dialog`, `sh-tooltip`, `sh-dropdown`.
  - Buttons: `sh-btn-primary`, `sh-btn-destructive`, `sh-btn-outline`, `sh-btn-sm/lg/icon`.
  - Layout utilities: `sh-flex`, `sh-grid`, `sh-gap-*`, `sh-p-*`, `sh-m-*`, sizing, and misc.

### Fixed

- CSS fallback values for `--foreground`, `--muted-foreground`, and `--border` updated to match host app's actual theme values.

## [0.1.0] - 2026-03-17

### Added

- Initial public release of the Shoehorn addon SDK with dedicated `backend`, `frontend`, and `testing` entry points.
- Backend TypeScript types for the QuickJS addon runtime, including the global `ctx` contract for logging, config, HTTP requests, entity operations, secrets, addon metadata, route handlers, and sync results.
- Frontend helper utilities for addon UI development, including vanilla component wrapping, Svelte prop extraction, shared addon styles, safe HTML builders, badge and link helpers, loading skeletons, and relative time formatting.
- Testing utilities with `createMockCtx` for local unit testing, including captured logs, captured HTTP requests, captured entity operations, configurable mock HTTP responses, and seeded addon config, secrets, and entities.
- SDK documentation in the README covering addon scaffolding, manifest structure, package setup, build configuration, backend sync handlers, frontend widgets, and test setup.
