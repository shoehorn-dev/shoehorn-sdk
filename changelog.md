# Changelog

All notable changes to `@shoehorn/addon-sdk` will be documented in this file.

The format is based on Keep a Changelog and this project follows Semantic Versioning.

## [Unreleased]

### Added

- Placeholder for upcoming SDK additions.

## [0.1.0] - 2026-03-17

### Added

- Initial public release of the Shoehorn addon SDK with dedicated `backend`, `frontend`, and `testing` entry points.
- Backend TypeScript types for the QuickJS addon runtime, including the global `ctx` contract for logging, config, HTTP requests, entity operations, secrets, addon metadata, route handlers, and sync results.
- Frontend helper utilities for addon UI development, including vanilla component wrapping, Svelte prop extraction, shared addon styles, safe HTML builders, badge and link helpers, loading skeletons, and relative time formatting.
- Testing utilities with `createMockCtx` for local unit testing, including captured logs, captured HTTP requests, captured entity operations, configurable mock HTTP responses, and seeded addon config, secrets, and entities.
- SDK documentation in the README covering addon scaffolding, manifest structure, package setup, build configuration, backend sync handlers, frontend widgets, and test setup.
