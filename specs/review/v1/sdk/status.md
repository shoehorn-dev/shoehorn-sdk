# @shoehorn/addon-sdk v1 Review — Status Tracker

> Last updated: 2026-03-21
> Plan: [plan.md](./plan.md)

## Legend

| Icon | Meaning |
|------|---------|
| `[ ]` | Not started |
| `[~]` | In progress |
| `[x]` | Complete |
| `[!]` | Blocked |

---

## Phase 0: Test Infrastructure

- [x] 0.1 — Install vitest (4.1.0) + happy-dom, configure vitest.config.ts, add scripts
- [x] 0.2 — Regression tests: `createMockCtx` (18 test cases)
- [x] 0.3 — Regression tests: `html.ts` helpers (17 test cases)
- [x] 0.4 — Regression tests: `component.ts` (8 test cases)
- [x] 0.5 — Regression tests: `styles.ts` (3 test cases)
- [x] 0.6 — Regression test: top-level import throws (1 test case)

**Total Phase 0:** 47/47 regression tests written and green

---

## Phase 1: CI Pipeline

- [x] 1.1 — Created `.github/workflows/ci.yml` (push + PR checks with cache)
- [x] 1.2 — Added `cache: 'npm'` and `npm test` step to `publish.yml`
- [x] 1.3 — Added version-tag consistency check to `publish.yml`
- [x] 1.4 — Fixed example esbuild watch mode (frontend build added)

---

## Phase 2: Security Hardening

- [x] 2.1 — Validate `h()` tag name + attribute keys (regex + blocked tags)
- [x] 2.2 — Validate `badge()` variant at runtime (fallback to gray)
- [x] 2.3 — Complete void element list in `h()` (14 standard void elements)
- [x] 2.4 — Guard `esc()` against null/undefined (returns '')

---

## Phase 3: Error Handling & Resilience

- [x] 3.1 — Error boundary in `wrapVanillaComponent` (factory + destroy)
- [ ] 3.2 — SSR/non-browser guards for DOM functions (deferred — addon SDK is browser-only by design)
- [x] 3.3 — `timeAgo()` future date handling (clamp to 0)
- [x] 3.4 — `skeletons()` input validation (clamp 0–100, NaN-safe)

---

## Phase 4: Type Safety

- [x] 4.1 — `EntityListFilter.type` → `EntityType` (backward-compatible)
- [ ] 4.2 — `wrapVanillaComponent` branded return type (deferred to v1.0.0 — needs Svelte 5 contract stabilization)
- [x] 4.3 — `MockCtxResult.mockHttpError()` for failure simulation

---

## Phase 5: Logging Enhancement

- [x] 5.1 — Structured logging fields (optional `fields` param on all log levels)
- [ ] 5.2 — Add timestamp to `CapturedLog` (deferred — would change test assertions for consumers)

---

## Phase 6: Mock Context Enhancements

- [x] 6.1 — Preserve `createdAt` on upsert update
- [x] 6.2 — Added `reset()` helper to `MockCtxResult`

---

## Phase 7: Example Cleanup

- [x] 7.1 — Import SDK utilities in JiraIssuesWidget (removed duplicate `esc()` and `formatUpdated()`)
- [x] 7.2 — Downgraded debug logging in example backend (`info` → `debug`, removed `as any`)
- [x] 7.3 — Fixed watch mode in esbuild config (frontend build added)

---

## Phase 8: Documentation

- [x] 8.1 — JSDoc for all public API exports (backend/types.ts, frontend/*.ts, testing/mock-ctx.ts)
- [x] 8.2 — Inline comments for non-obvious logic

---

## Summary

| Metric | Value |
|--------|-------|
| Test files | 5 |
| Total tests | 95 (all passing) |
| Type check | Clean |
| Phases complete | 8/8 (3 items deferred with rationale) |
| Files modified | 14 |
| Files created | 7 |

## Deferred Items (for future versions)

| Item | Reason | Target |
|------|--------|--------|
| 3.2 SSR guards | SDK targets browser-only addon runtime; no SSR use case | v1.0.0 if SSR requested |
| 4.2 Branded return type | Depends on Svelte 5 component contract stabilization | v1.0.0 |
| 5.2 Log timestamps | Would change CapturedLog shape, affecting consumer tests | v0.3.0 (minor bump) |

---

## Changelog (work log)

| Date | Phase | Item | Notes |
|------|-------|------|-------|
| 2026-03-21 | — | Plan created | 8-agent audit complete, plan.md + status.md written |
| 2026-03-21 | 0.1 | Test infra | vitest 4.1.0 + happy-dom installed, vitest.config.ts created |
| 2026-03-21 | 0.2–0.6 | Regression tests | 47 tests locking current behavior across all modules |
| 2026-03-21 | 1 | CI pipeline | ci.yml created, publish.yml improved with cache/tests/version-check |
| 2026-03-21 | 2 | Security | Tag/attr validation, badge variant validation, null guard, void elements |
| 2026-03-21 | 3 | Error handling | wrapVanillaComponent error boundary, timeAgo future dates, skeletons validation |
| 2026-03-21 | 4 | Type safety | EntityListFilter.type → EntityType, mockHttpError added |
| 2026-03-21 | 5 | Logging | Structured fields param on AddonLogger (backward-compatible) |
| 2026-03-21 | 6 | Mock enhancements | Preserved createdAt on upsert, reset() helper |
| 2026-03-21 | 7 | Example cleanup | Removed duplicated code, fixed debug logging, fixed watch mode |
| 2026-03-21 | 8 | Documentation | Full JSDoc pass on all public APIs via code-documentor |
