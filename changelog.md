# Changelog

All notable changes to `@shoehorn-dev/addon-sdk` will be documented in this file.

The format is based on Keep a Changelog and this project follows Semantic Versioning.

## [Unreleased]

### Added

- Reads: questions people and AI agents can ask your addon. Name them under `addon.reads` in the manifest and answer in `handleRead`. While it answers, `ctx` only reads. `ReadRequest` is its type, and `createMockCtx()` has `ask()`, which asks a read as Shoehorn does. Needs Shoehorn 0.8.0.
- `ctx.docs`: an addon writes documents, such as the pages of a wiki, and people find them in search and agents over MCP. `upsertMany()`, `listMine()` and `delete()`, with the `docs:write` scope. Everyone who can sign in can read them. `createMockCtx()` has it with Shoehorn's rules, a `docs` option, `docOps` and `storedDocs()`. Needs Shoehorn 0.8.0.
- `ctx.entities.listMine()`: what your addon wrote, page by page. Nothing is skipped when entities are written or deleted meanwhile. Needs Shoehorn 0.8.0.
- The README covers a first import that takes many runs, removing what is gone from the source, and who sees what an addon imports.
- `storedEntities()` on what `createMockCtx()` returns: the entities in the mock catalog, so a test can check what the addon wrote without giving it `entities:read`.
- `mockHttpResponse()` also takes a function that makes the answer from the request, for an API with pages.
- `ctx.entities.upsertMany()`, which writes up to 100 entities in one call and lists the ones it refused. Needs Shoehorn 0.8.0.
- The `entities:own` scope: a team whose slug your addon writes as `owner` owns the entity. `createMockCtx()` takes the `teams` that exist. Needs Shoehorn 0.8.0.
- `hosts` on a secret field and `secretHeaders` in `ctx.http.request()`: Shoehorn sends the secret to those hosts only, and your code can't read it. `createMockCtx()` does the same. Needs Shoehorn 0.8.0.
- `webhook` on a secret field: Shoehorn checks the webhooks GitHub, GitLab, Stripe or a Standard Webhooks sender signs, and `handleWebhook` gets `sender` and `id`. Your code can't read the secret. Needs Shoehorn 0.8.0.
- `ctx.state`, which keeps up to 100 small values between runs, such as how far a sync got. Needs Shoehorn 0.8.0.
- `ctx.state.update()`, which changes a value without losing what another run writes at the same moment. Needs Shoehorn 0.8.0.
- `createMockCtx()` has both, with Shoehorn's limits, a `state` option and `stateOps`.
- The README covers `limits` in the manifest, which asks for more memory, time or HTTP requests. Needs Shoehorn 0.8.0.
- Types for `atob()`, which needs Shoehorn 0.8.0, and for `console.log()` and the timers.
- `sandboxGlobals` in the testing entry point: `btoa()` and `atob()` as Shoehorn runs them, for tests in Node.
- `AddonEntityInput` and `WritableEntityType`.
- `createMockCtx()` applies your manifest as Shoehorn does: the scopes, the URLs and methods in `permissions.network`, and the declared secrets.
- `httpRequests[n].sent`: the request as Shoehorn sends it, with the method in upper case, header names in lower case and every value as text.
- A conformance suite in `conformance/`. Shoehorn records what its runtime answers to each scenario, and the mock has to give the same.
- `ErrorCode`, `isAddonError()`, `AddonError` and `AddonErrorCode` in the backend entry point. From Shoehorn 0.8.0 every error a `ctx` call throws has a `code`: `VALIDATION`, `PERMISSION_DENIED`, `NOT_FOUND`, `RATE_LIMITED`, `UPSTREAM`, `RESPONSE_TOO_LARGE`, `CONFLICT` or `INTERNAL`. The README has the table. `isAddonError()` also takes a code a later Shoehorn adds.
- A log line in `createMockCtx()` keeps the fields Shoehorn keeps: as JSON holds them, the first 20 by name, and a long value cut. `fieldsLeftOut` marks a line whose fields couldn't be written.
- `RouteResponse.body` is optional, for an answer without a body.
- The type check of `examples/jira-sync` refuses browser and Node APIs in backend code, as a project from `shoehorn addon init` does. Its manifest asks Jira for `GET` only.
- `code` on each entry of `failed` in what `upsertMany()` returns.
- `mockHttpFailure()`, which makes a request fail in a test the way Shoehorn reports it.
- `ctx.shoehorn.version`: the Shoehorn that runs the addon. Needs Shoehorn 0.8.0.
- `manifest.schema.json`, the JSON Schema of `manifest.json`. Name it in `"$schema"` and your editor completes and checks the manifest.
- `SHOEHORN_VERSION` in the testing entry point, and a `shoehornVersion` option for `createMockCtx()`.
- The README says which SDK goes with which Shoehorn, how `minShoehornVersion` keeps an addon off one that is too old, and what can change while the SDK is a preview.
- `ADDON_GUIDE.md` in the package: how an addon works and where it goes wrong, for coding assistants. The `AGENTS.md` that `shoehorn addon init` writes points at it.
- `LIMITS` in the backend entry point: every limit Shoehorn puts on an addon, with what happens at each in its JSDoc. The values come from Shoehorn's own list with `npm run conformance:pull`, and the mock uses them. The types name the limits that apply to each `ctx` call.
- The README says what happens to an error a sync doesn't catch: from Shoehorn 0.8.0 its code stays on the run, for `shoehorn addon runs` and MCP to show.
- `WebhookRequest` and `WebhookResponse`: what `handleWebhook` gets and what it answers. The README has a section on webhooks.
- `LIMITS.secretsPerMinute` and `LIMITS.secretsAtOnce`. From Shoehorn 0.8.0, `ctx.secrets` reads wait for their turn as `ctx.entities` and `ctx.state` calls do: 1,200 a minute, 200 at once.
- `LIMITS.runsAtOnceForOneAddon`: how many runs of one addon go at once, 4 on the smallest pod. A call over that waits, and doesn't hold up other addons while it does.

### Changed

- A field Shoehorn doesn't know throws `VALIDATION`, in `ctx.entities` calls and in the mock. `tag` instead of `tags` used to be dropped without a word.
- The README's examples send the token with `secretHeaders`, so the addon's code never holds it.
- The example removes nothing when Jira answers with an empty list, and sends its token to Jira's hosts only.
- The SDK is on [JSR](https://jsr.io/@shoehorn-dev/addon-sdk). Install it with `npx jsr add --save-dev @shoehorn-dev/addon-sdk`. Imports stay the same.
- The types of `ctx` and the sandbox's other globals are in `globals.d.ts`. Name it in your `tsconfig.json`: `"files": ["node_modules/@shoehorn-dev/addon-sdk/globals.d.ts"]`. They used to come with an import from the backend entry point.
- Working on the SDK takes Node 24 or later. CI runs on 24 and 26.
- `examples/jira-sync` is no longer in the package. It's in the [repository](https://github.com/shoehorn-dev/shoehorn-sdk/tree/main/examples/jira-sync).
- `examples/jira-sync` is the reference addon from shoehorn-addons, copied file for file by `npm run example:pull`, with its tests. It pages through Jira, goes on with a large project in the next run, removes what is gone from Jira, and reports Jira's failures as failed runs. The copy that shipped before failed against Jira Cloud.
- `createMockCtx()` needs your `manifest` (`manifest.json`, parsed) and throws without one. The addon's slug, version and tier come from it.
- The mock throws for a request you registered no answer for, and names the method and URL. It used to answer an empty 200, which hid a typo in a URL.
- The mock holds an entity to Shoehorn's rules, with Shoehorn's error messages. An id has to start with the addon's slug, as in `my-addon:item-1`. A test that wrote `svc-1` now fails as it would in Shoehorn.
- In the mock, a seeded entity whose id doesn't start with the addon's slug belongs to someone else. The addon reads it and can't change or delete it.
- The mock answers a request as Shoehorn does: a JSON body given as text is parsed, `Set-Cookie` and `Server` are kept back, and a redirect is followed to the answer you registered for where it leads. Matchers get the method in upper case.
- `httpRequests` holds what went out. A call Shoehorn refuses sends nothing and isn't in it.
- The mock lists entities by name and secrets by key, and `logs[n].message` is always text.
- The mock throws errors with Shoehorn's codes, and refuses a wrong type in an argument as Shoehorn 0.8.0 does. `ctx.entities.get(5)` passed in the mock before.
- In the mock, a request that keeps being redirected stops after five requests, as in Shoehorn. It sent six. A redirect to plain HTTP isn't followed.
- `createMockCtx()` refuses a manifest whose `minShoehornVersion` is newer than the mock, as publishing would.
- The example's manifest names its schema and the Shoehorn it needs.

- `ctx.entities.get()` is typed as `{ entity: AddonEntity | null }`, which is what Shoehorn 0.8.0 answers. TypeScript now asks you to check for `null`, and the mock returns it instead of throwing.
- The mock's `ctx.http.request()` throws for options Shoehorn 0.8.0 refuses, such as an object as `body` or a `null` header, and logs a warning for an option it doesn't know.
- Header values in `HttpRequestOptions` can be numbers, booleans or `undefined`.
- `ctx.entities.upsert()` can answer `unchanged`, in the types and in the mock.
- `upsert()` and `upsertMany()` accept only the seven types Shoehorn lets an addon write. A literal such as `type: "deployment"` no longer compiles; it was already refused when it ran. Neither does an entity you typed with `EntityType`: use `AddonEntityInput` or `WritableEntityType`.
- The mock lower-cases response header names and refuses the secret keys Shoehorn refuses.
- The README lists what each call returns and which web APIs the sandbox doesn't have.
- The README says when the `owner` an addon writes on an entity is a label.
- The README says how Shoehorn 0.8.0 paces HTTP, entity and state calls, and how to sync more than fits in one run.
- The README covers `async` handlers, handlers that return nothing, and timers, as they work from Shoehorn 0.8.0.
- `SyncResult` and the README say what makes a sync a failed one, and when Shoehorn 0.8.0 switches an addon off.
- The README says how `sync.schedule` works from Shoehorn 0.8.0: real cron in UTC, checked when you publish.
- `LIMITS.syncGapSeconds` is 45, up from 40. A sync you start by hand no longer takes the next scheduled sync away.
- In the mock, an answer over 1 MB throws `RESPONSE_TOO_LARGE`, as in Shoehorn. It used to arrive whole, so a test passed where a published addon failed.
- `ctx.log` never throws, in Shoehorn 0.8.0 and in the mock. Fields that can't be written as JSON, such as an object that holds itself, are left out and the line is still logged. A log call in a `catch` block could throw over the error it was reporting.
- The mock lists entities that share a name in the order of their ids, as Shoehorn 0.8.0 does. Paging through them meets each one once.
- The example asks Jira for half as many issues when a page is over 1 MB (`RESPONSE_TOO_LARGE`), and for nothing less when the request failed on the way. It gives a request no more time than the run has left, and it handles a project key with an underscore.
- `@shoehorn-dev/addon-sdk/frontend` isn't supported in the SDK preview: Shoehorn 0.8.0 doesn't load addon widgets and tabs. The entry point stays, so existing projects still build.
- `EntityType` now accepts k8s kinds (`deployment`, `statefulset`, `daemonset`, `cronjob`, `ingress`, `pod`) and any other platform-validated type string. Known types still autocomplete.

### Removed

- `ctx.cache`, `ctx.events`, `ctx.db`, `ctx.search`, `ctx.kv` and `ctx.notifications`, with their types, their mocks and the `adapters` option of `createMockCtx()`. Shoehorn never had them, so code that called them passed its tests and failed once published. Use `ctx.state` to keep values between runs. Take their scopes out of your manifest: Shoehorn 0.8.0 refuses a publish that asks for them.
- The `addon` option of `createMockCtx()`. `ctx.addon` now comes from the manifest.
- The README no longer lists the `full` tier. It gave an addon nothing that `scripted` doesn't.

### Fixed

- The README's walkthrough matches Shoehorn 0.8.0: publishing installs and loads the addon, settings and secrets have their real pages and commands, and the sync, log and secret calls are the ones that exist. Its tests are real ones for the walkthrough's code.
- The package's repository links point at `shoehorn-dev/shoehorn-sdk`.
- The types said a response body is parsed only when its `Content-Type` is `application/json`, and that a `timeout` over 30 seconds throws. A body is parsed whenever it is valid JSON, and a longer timeout is lowered to 30.
- The example could delete every entity it had written when a run stopped in the last step of a pass. The next pass wrote them again as new ones.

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
