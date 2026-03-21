# @shoehorn/addon-sdk v1 Review — Implementation Plan

> Generated: 2026-03-21 from 8-agent audit (build-master, logging-master, database-designer,
> architect, concurrency-expert, code-reviewer, test-automator, exception-handling-master)

## Context

- **Current version:** 0.1.0
- **Target version:** 0.2.0 (non-breaking improvements + test suite + CI)
- **Platform runtime:** Go 1.26.1 (backend host bridge)
- **Test framework:** vitest (latest) + happy-dom
- **Approach:** TDD — write failing tests first, then fix. Never break existing public API.
- **Constraint:** All changes must be backward-compatible. No breaking changes to exported types or functions.

---

## Phase 0: Test Infrastructure (Foundation)

> Everything depends on this. No code changes until tests exist for current behavior.

### 0.1 — Install test tooling

- Add `vitest@1.26.1` and `happy-dom` as devDependencies
- Create `vitest.config.ts` with happy-dom environment for frontend tests
- Add `"test"` and `"test:coverage"` scripts to `package.json`
- Verify `npm test` runs and passes (zero tests initially)

### 0.2 — Regression tests for `createMockCtx` (`src/testing/mock-ctx.ts`)

Write tests **before any changes** to lock in current behavior:

| Test | What it locks |
|------|--------------|
| `ctx.log.info/warn/error/debug` capture messages with correct level | Lines 100-103 |
| `ctx.config.get()` returns configured value, `''` for missing | Line 107 |
| `ctx.secrets.get()` returns secret, `''` for missing | Line 162 |
| `ctx.secrets.list()` returns key names | Line 163 |
| `ctx.http.request()` captures method/url/options | Lines 111-112 |
| `ctx.http.request()` returns matched response from `mockHttpResponse` | Lines 113-116 |
| `ctx.http.request()` returns default `{ status: 200, body: {}, headers: {} }` when no match | Line 118 |
| `ctx.entities.get()` returns entity by `serviceId` | Lines 123-127 |
| `ctx.entities.get()` throws `Error("Entity not found: ...")` for missing ID | Line 126 |
| `ctx.entities.list()` returns all entities when no filter | Lines 129-139 |
| `ctx.entities.list()` filters by `type`, `lifecycle`, `owner` | Lines 132-134 |
| `ctx.entities.list()` respects `offset` and `limit`, returns correct `total` | Lines 135-139 |
| `ctx.entities.upsert()` inserts new entity with timestamps | Lines 141-150 |
| `ctx.entities.upsert()` updates existing entity by `serviceId` | Lines 145-147 |
| `ctx.entities.delete()` removes entity | Lines 153-157 |
| `ctx.entities.delete()` is idempotent (no throw on missing) | Lines 155-156 |
| `ctx.addon` returns metadata with defaults | Lines 84-88 |
| All operations push to `entityOps` array | Lines 124, 130, 142, 154 |

### 0.3 — Regression tests for `html.ts` (`src/frontend/html.ts`)

Environment: happy-dom (needs `document.createElement`)

| Test | What it locks |
|------|--------------|
| `esc('<script>')` returns `&lt;script&gt;` | Line 8-12 |
| `esc('&')` returns `&amp;` | XSS prevention |
| `esc('')` returns `''` | Empty input |
| `h('div', { class: 'foo' }, 'bar')` returns `<div class="foo">bar</div>` | Lines 24-41 |
| `h('br', null)` returns `<br />` (void element) | Line 37-38 |
| `h('div', null)` returns `<div></div>` (no children) | Line 40 |
| `h('a', { href: '"><script>' })` escapes attribute values | Line 32 |
| `badge('ok', 'green')` returns span with `sh-badge sh-badge-green` class | Line 52-53 |
| `badge('x')` defaults to `gray` variant | Line 52 |
| `link('Go', '/foo')` returns internal link | Lines 63-70 |
| `link('Go', '/foo', { external: true })` adds `target="_blank"` | Line 68 |
| `skeletons(3)` returns 3 `.sh-skeleton` divs | Line 77-78 |
| `skeletons(0)` returns `''` | Edge case |
| `timeAgo('')` returns `''` | Line 88 |
| `timeAgo(recentIso)` returns `'just now'` for < 1 min | Line 92 |
| `timeAgo(minutesAgoIso)` returns `'Nm ago'` | Line 93 |
| `timeAgo(hoursAgoIso)` returns `'Nh ago'` | Line 95 |
| `timeAgo(daysAgoIso)` returns `'Nd ago'` | Line 97 |
| `timeAgo(oldIso)` returns `toLocaleDateString()` for 30+ days | Line 98 |
| `timeAgo('not-a-date')` returns the input string | Line 99-100 |

### 0.4 — Regression tests for `component.ts` (`src/frontend/component.ts`)

| Test | What it locks |
|------|--------------|
| `extractPlainProps({}, [])` returns `{}` | Line 23-24 |
| `extractPlainProps(null, keys)` returns `{}` | Line 24 |
| `extractPlainProps({ a: 1 }, ['a'])` returns `{ a: 1 }` | Lines 28-31 |
| `extractPlainProps({ a: () => 42 }, ['a'])` calls function, returns `{ a: 42 }` | Line 28-29 |
| `extractPlainProps({ a: undefined }, ['a'])` excludes undefined | Line 31 |
| Throwing getter is silently skipped | Lines 32-33 |
| `wrapVanillaComponent(factory)` returns function with `$$typeof` symbol | Line 77 |
| Cleanup function calls `instance.destroy()` and removes container | Lines 70-73 |

### 0.5 — Regression tests for `styles.ts` (`src/frontend/styles.ts`)

| Test | What it locks |
|------|--------------|
| `ADDON_STYLES` contains `.sh-widget` class | Snapshot |
| `injectStyles()` adds `<style data-addon-styles="shoehorn-sdk">` to document.head | Lines 248-254 |
| `injectStyles()` is idempotent (second call adds nothing) | Line 249 |

### 0.6 — Regression test for `src/index.ts`

| Test | What it locks |
|------|--------------|
| Importing top-level module throws with descriptive message | Lines 9-12 |

---

## Phase 1: CI Pipeline

### 1.1 — Add `ci.yml` workflow

```yaml
on: [push, pull_request] -> main
jobs: install, type-check, test, test:coverage
```

- Use `actions/setup-node` with `cache: 'npm'`
- Run `npm run check` (type-check)
- Run `npm test`
- Upload coverage report as artifact

### 1.2 — Add dependency caching to `publish.yml`

- Add `cache: 'npm'` to existing `setup-node` step (line 30)
- Add `npm test` step before `npm pack --dry-run`

### 1.3 — Add version-tag consistency check to `publish.yml`

- Verify `"v" + package.json.version === GITHUB_REF_NAME` before publish

### 1.4 — Fix example `esbuild.config.mjs` watch mode

- Watch mode (`examples/jira-sync/esbuild.config.mjs:34`) only builds backend — add frontend build to watch

---

## Phase 2: Security Hardening (XSS Prevention)

> TDD: write attack-vector tests first, then fix.

### 2.1 — Validate `h()` tag name

**Test first:**
- `h('script', null, 'alert(1)')` should throw or sanitize
- `h('div onclick=alert(1)', null)` should throw or sanitize
- `h('DIV', null)` should work (case-insensitive valid tags)

**Fix:** Add runtime tag validation: `/^[a-zA-Z][a-zA-Z0-9-]*$/` allowlist check in `h()` (line 24).
Also validate attribute keys with same pattern (line 31).

### 2.2 — Validate `badge()` variant at runtime

**Test first:**
- `badge('x', 'red"><script>alert(1)</script>' as any)` should use fallback `gray`

**Fix:** Add `VALID_VARIANTS` Set, fallback to `'gray'` for unknown variants (line 52-53).

### 2.3 — Complete void element list in `h()`

**Test first:**
- `h('area', null)`, `h('col', null)`, etc. should self-close

**Fix:** Expand void element set to include: `area`, `base`, `br`, `col`, `embed`, `hr`, `img`, `input`, `link`, `meta`, `param`, `source`, `track`, `wbr` (line 37).

### 2.4 — Guard `esc()` against null/undefined

**Test first:**
- `esc(null as any)` should return `''`
- `esc(undefined as any)` should return `''`

**Fix:** Add guard at top of `esc()` (line 8).

---

## Phase 3: Error Handling & Resilience

### 3.1 — Error boundary in `wrapVanillaComponent`

**Test first:**
- Factory that throws → should render error fallback into container, not propagate
- `destroy()` that throws → cleanup should not propagate, container still removed

**Fix:** Wrap `factory()` call (line 67) and `instance.destroy()` call (line 71) in try-catch.

### 3.2 — SSR/non-browser guards

**Test first:**
- `injectStyles()` in environment without `document` → should be no-op (not throw)
- `esc()` in environment without `document` → should use string-based fallback

**Fix:** Add `typeof document !== 'undefined'` guards to `esc()`, `h()`, `injectStyles()`.
For `esc()`, add string-based HTML entity replacement fallback.

### 3.3 — `timeAgo()` future date handling

**Test first:**
- `timeAgo(futureIso)` should return `'just now'` (not negative values)

**Fix:** Clamp `mins` to `Math.max(0, mins)` (line 91).

### 3.4 — `skeletons()` input validation

**Test first:**
- `skeletons(-1)` returns `''`
- `skeletons(NaN)` returns `''`
- `skeletons(Infinity)` returns max 100 skeletons

**Fix:** Clamp count: `Math.max(0, Math.min(Math.floor(count) || 0, 100))`.

---

## Phase 4: Type Safety Improvements

### 4.1 — `EntityListFilter.type` → `EntityType`

**Test first:** (type-level, verified by `tsc --noEmit`)
- Existing mock-ctx tests still pass (string values match EntityType union)

**Fix:** Change `type?: string` to `type?: EntityType` in `EntityListFilter` (types.ts:47).

### 4.2 — `wrapVanillaComponent` return type

**Test first:**
- Return value has `$$typeof` symbol
- Return value is callable

**Fix:** Define `SvelteCompatibleComponent` branded type, return it instead of `unknown` (component.ts:53).

### 4.3 — Improve `MockCtxResult` with error simulation

**Test first:**
- `mockHttpError(() => true, new Error('timeout'))` causes `http.request` to throw
- Entity operations can be configured to throw

**Fix:** Add `mockHttpError()` method to `MockCtxResult`. Add optional `entityErrors` config.

---

## Phase 5: Logging Interface Enhancement

### 5.1 — Structured logging fields (backward-compatible)

**Test first:**
- `ctx.log.info('msg')` still works (no fields)
- `ctx.log.info('msg', { key: 'val' })` captures fields in `CapturedLog`
- All 4 levels support optional fields

**Fix:** Update `AddonLogger` signature to `info(message: string, fields?: Record<string, unknown>): void`.
Update `CapturedLog` to include optional `fields`. Update mock-ctx accordingly.

### 5.2 — Add `CapturedLog` timestamp

**Test first:**
- Each captured log has a `timestamp` field (ISO string)

**Fix:** Add `timestamp` to `CapturedLog`, populate in mock-ctx.

---

## Phase 6: Mock Context Enhancements

### 6.1 — Preserve `createdAt` on upsert update

**Test first:**
- Upsert existing entity preserves original `createdAt`, only updates `updatedAt`

**Fix:** In mock-ctx `upsert` handler, read original `createdAt` before overwriting (line 146-147).

### 6.2 — Add `reset()` helper

**Test first:**
- After operations, `reset()` clears `logs`, `httpRequests`, `entityOps`

**Fix:** Add `reset()` to `MockCtxResult`.

---

## Phase 7: Example Cleanup

### 7.1 — Import SDK utilities in JiraIssuesWidget

- Replace local `esc()` (widget line 28-32) with `import { esc, timeAgo } from '@shoehorn/addon-sdk/frontend'`
- Replace local `formatUpdated()` (widget line 34-48) with `timeAgo()`

### 7.2 — Downgrade debug logging in example backend

- Lines 165-166 (`URL=...`, `Jira status=...`): change `ctx.log.info` → `ctx.log.debug`
- Line 175 (`as any`): type properly or remove

### 7.3 — Fix watch mode in esbuild config

- Add frontend build to watch mode branch (esbuild.config.mjs:34)

---

## Phase 8: Documentation (code-documentor)

### 8.1 — JSDoc for all public API exports

- `AddonLogger` — explain synchronous semantics, QuickJS sandbox context
- `AddonHttp.request` — document synchronous nature, QuickJS sandbox (hosted by Go 1.26.1) runtime
- `AddonEntities` — document upsert behavior, entity lifecycle
- All html.ts functions — document XSS safety guarantees, DOM requirement
- `wrapVanillaComponent` — document Svelte 5 integration contract
- `createMockCtx` — document all options and return values

### 8.2 — Inline comments for non-obvious logic

- `component.ts` Svelte 5 anchor insertion logic (lines 59-64)
- `mock-ctx.ts` HTTP matcher resolution order (lines 113-116)
- `html.ts` void element check purpose (line 37)

---

## Dependency Summary

```
Phase 0 (tests) ──► Phase 1 (CI) ──► Phase 8 (docs)
     │                                      ▲
     ├──► Phase 2 (security) ───────────────┤
     ├──► Phase 3 (error handling) ─────────┤
     ├──► Phase 4 (type safety) ────────────┤
     ├──► Phase 5 (logging) ────────────────┤
     ├──► Phase 6 (mock enhancements) ──────┤
     └──► Phase 7 (example cleanup) ────────┘
```

Phases 2-7 can be done in any order but all depend on Phase 0 regression tests.
Phase 8 (docs) runs last to document final state.

---

## Risk Mitigation

| Risk | Mitigation |
|------|-----------|
| Breaking existing addon code | All type changes are additive (optional fields). Regression tests lock current behavior. |
| `EntityListFilter.type` string → EntityType | EntityType is a string union; existing string values that match will still compile. |
| `esc()` SSR fallback differs from DOM version | Test both paths produce identical output for common inputs. |
| `wrapVanillaComponent` error boundary changes render behavior | Only activates on errors; normal path unchanged. Test both paths. |
| QuickJS sandbox (hosted by Go 1.26.1) compat | Backend types are interface-only; no runtime code. QuickJS compat is a platform concern, not SDK. |
