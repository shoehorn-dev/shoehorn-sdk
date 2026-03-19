# @shoehorn/addon-sdk

SDK for building Shoehorn addons. Provides TypeScript types, UI styling, component helpers, HTML utilities, and testing mocks.

## Getting Started

There are two ways to start building an addon:

### Option A: Scaffold with the CLI

```bash
shoehorn addon init my-addon        # defaults to --tier scripted
cd my-addon
npm install
shoehorn addon dev                  # watch mode with auto-rebuild
```

> **Tiers**: `--tier declarative` (config-only, no code), `--tier scripted` (default, backend + frontend), `--tier full` (advanced, custom runtime hooks).

### Option B: Copy a working example

The [`examples/jira-sync`](./examples/jira-sync) directory is a complete, production-ready addon you can use as a starting point. It demonstrates backend sync, config/secrets, route handling, and a dashboard widget.

```bash
cp -r node_modules/@shoehorn/addon-sdk/examples/jira-sync my-addon
cd my-addon
# Update slug, name, and description in manifest.json
npm install
npm run build
shoehorn addon publish      # publish to your Shoehorn instance
# Then configure secrets via Admin > Addons > my-addon > Configure
```

---

### Walkthrough: building an addon step by step

The rest of this guide walks through each file in detail. The project structure looks like this:

```
my-addon/
  manifest.json
  package.json
  tsconfig.json
  esbuild.config.mjs
  .gitignore
  src/
    index.ts          # Backend entry (runs in QuickJS sandbox)
    frontend.ts       # Frontend entry (runs in browser)
    widget.ts         # Dashboard widget component
    index.test.ts     # Unit tests
```

> **No `.env` files needed.** Config values and secrets are entered through the Shoehorn admin UI after installing the addon, not baked into the build. See [Secrets & Configuration](#secrets--configuration) for details.

Create a `.gitignore` to keep build output out of version control:

```gitignore
node_modules/
dist/
*.tgz
```

### 2. Create `manifest.json`

Every addon needs a manifest that declares its metadata, permissions, and extension points.

```json
{
  "schemaVersion": 1,
  "kind": "addon",
  "metadata": {
    "slug": "my-addon",
    "name": "My Addon",
    "version": "0.1.0",
    "description": "Example addon that syncs data from an external API.",
    "author": { "name": "Your Name" },
    "category": "integrations",
    "tier": "free"
  },
  "addon": {
    "tier": "scripted",
    "runtime": "quickjs",
    "permissions": {
      "network": [{ "url": "https://api.example.com/*" }],
      "shoehorn": ["secrets:read", "entities:read", "entities:write"]
    },
    "sync": {
      "schedule": "*/15 * * * *",
      "function": "sync"
    },
    "frontend": {
      "widgets": [
        {
          "id": "status-board",
          "label": "Status Board",
          "componentName": "StatusBoard",
          "size": {
            "default": { "w": 3, "h": 2 },
            "min": { "w": 2, "h": 2 }
          }
        }
      ]
    },
    "config": {
      "api_base_url": {
        "label": "API Base URL",
        "type": "text",
        "required": true,
        "placeholder": "https://api.example.com"
      },
      "api_token": {
        "label": "API Token",
        "type": "secret",
        "required": true
      }
    }
  }
}
```

Key fields:
- **`permissions.network`** - URLs the addon is allowed to call (enforced at runtime)
- **`permissions.shoehorn`** - Platform API scopes (`entities:read`, `entities:write`, `secrets:read`)
- **`sync.schedule`** - Cron expression for background sync
- **`sync.function`** - Exported function name the runtime calls
- **`config`** - Admin-configurable settings (shown in the addon settings UI)
- **`frontend.widgets`** / **`frontend.entityTabs`** - UI extension points

### 3. Create `package.json`

```json
{
  "name": "my-addon",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "node esbuild.config.mjs",
    "dev": "node esbuild.config.mjs --watch",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "devDependencies": {
    "@shoehorn/addon-sdk": "^0.1.0",
    "esbuild": "^0.21.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

### 4. Create `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ES2020",
    "moduleResolution": "bundler",
    "strict": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "verbatimModuleSyntax": true
  },
  "include": ["src"]
}
```

### 5. Create `esbuild.config.mjs`

Two bundles: backend (IIFE for QuickJS) and frontend (ESM for browser).

```javascript
import { build } from 'esbuild';

const isWatch = process.argv.includes('--watch');

// Backend bundle: runs in QuickJS sandbox
await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  outfile: 'dist/addon.js',
  format: 'iife',
  globalName: '__addon__',
  footer: { js: 'if(typeof __addon__!=="undefined"){for(var k in __addon__)globalThis[k]=__addon__[k];}' },
  target: 'es2020',
  platform: 'neutral',
  minify: !isWatch,
  sourcemap: isWatch,
});
console.log('Build complete: dist/addon.js');

// Frontend bundle: loaded by Shoehorn addon loader in the browser
await build({
  entryPoints: ['src/frontend.ts'],
  bundle: true,
  outfile: 'dist/frontend.js',
  format: 'esm',
  target: 'es2020',
  platform: 'browser',
  minify: !isWatch,
  sourcemap: isWatch,
});
console.log('Build complete: dist/frontend.js');
```

### 6. Write the backend (`src/index.ts`)

The backend runs in a QuickJS sandbox. The runtime provides a global `ctx` object with logging, config, HTTP, entities, and secrets. The SDK types this automatically via ambient declarations.

```typescript
import type { RouteRequest, RouteResponse, SyncResult } from '@shoehorn/addon-sdk/backend';

// --- Sync function (called on schedule by the runtime) ---

export function sync(): SyncResult {
  const baseUrl = ctx.config.get('api_base_url');
  const token = ctx.secrets.get('api_token');

  if (!baseUrl) {
    ctx.log.error('api_base_url not configured');
    return { success: false, message: 'api_base_url not configured' };
  }

  ctx.log.info('Starting sync from ' + baseUrl);

  const resp = ctx.http.request('GET', baseUrl + '/items', {
    headers: { 'Authorization': 'Bearer ' + token },
  });

  if (resp.status !== 200) {
    ctx.log.error('API returned ' + resp.status);
    return { success: false, message: 'HTTP ' + resp.status };
  }

  const items = (resp.body as { items: Array<{ id: string; name: string; status: string }> }).items;
  let synced = 0;

  for (const item of items) {
    try {
      ctx.entities.upsert({
        serviceId: 'my-addon:' + item.id,
        name: item.name,
        type: 'service',
        tags: ['my-addon', 'status:' + item.status],
        links: [{ name: 'External', url: baseUrl + '/items/' + item.id, icon: 'ExternalLink' }],
      });
      synced = synced + 1;
    } catch (e) {
      ctx.log.error('Failed to upsert item ' + item.id);
    }
  }

  ctx.log.info('Sync complete: ' + synced + '/' + items.length);
  return { success: true, itemsSynced: synced };
}

// --- Route handler (serves custom API endpoints under /api/v1/addons/my-addon/*) ---

export function handleRoute(request: RouteRequest): RouteResponse {
  if (request.path === '/ping') {
    return { status: 200, body: { message: 'pong' } };
  }

  if (request.path === '/items') {
    return handleListItems();
  }

  return { status: 404, body: { error: 'not found' } };
}

function handleListItems(): RouteResponse {
  const baseUrl = ctx.config.get('api_base_url');
  const token = ctx.secrets.get('api_token');

  if (!baseUrl) {
    return { status: 200, body: { items: [], error: 'not configured' } };
  }

  try {
    const resp = ctx.http.request('GET', baseUrl + '/items', {
      headers: { 'Authorization': 'Bearer ' + token },
    });

    if (resp.status !== 200) {
      return { status: 200, body: { items: [], error: 'API returned ' + resp.status } };
    }

    return { status: 200, body: resp.body };
  } catch (e) {
    return { status: 500, body: { error: 'Failed to fetch items' } };
  }
}
```

Key rules:
- **`ctx.config.get()` for text fields, `ctx.secrets.get()` for secrets** - Config fields with `type: "secret"` in the manifest are stored encrypted and must be read via `ctx.secrets.get()`. Using `ctx.config.get()` for a secret key will return an empty string. Your manifest must include `"secrets:read"` in `permissions.shoehorn`.
- **No `++`/`--`** - QuickJS runtime has quirks; use `synced = synced + 1`
- **`export` your functions** - The runtime looks for `sync` and `handleRoute` on the global scope
- **`ctx` is global** - No need to import it; the SDK provides ambient types
- **HTTP is synchronous** - `ctx.http.request()` blocks and returns the response (no async/await)

### 7. Write the frontend (`src/frontend.ts` + `src/widget.ts`)

The frontend is an ESM module loaded by Shoehorn's addon loader. Components are vanilla JS (not Svelte) to avoid runtime conflicts. The SDK provides `wrapVanillaComponent` to make them Svelte 5 compatible.

**`src/widget.ts`** - The widget component:

```typescript
import { injectStyles, esc, skeletons, badge, link, timeAgo } from '@shoehorn/addon-sdk/frontend';
import type { ComponentFactoryOptions } from '@shoehorn/addon-sdk/frontend';

interface WidgetProps {
  addonSlug: string;
  size?: { w: number; h: number };
  [key: string]: unknown;
}

export function createWidget({ target, props }: ComponentFactoryOptions<WidgetProps>) {
  injectStyles();

  async function load() {
    target.innerHTML = `<div class="sh-widget"><div style="padding:16px;">${skeletons(4)}</div></div>`;

    try {
      const res = await fetch(`/api/v1/addons/${props.addonSlug}/items`, { credentials: 'include' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      render(data.items ?? []);
    } catch (err) {
      target.innerHTML = `<div class="sh-widget"><div class="sh-error">
        <p class="sh-error-title">Failed to load</p>
        <p class="sh-error-desc">${esc(String(err))}</p>
        <button class="sh-btn" data-retry style="margin-top:8px;">Retry</button>
      </div></div>`;
      target.querySelector('[data-retry]')?.addEventListener('click', load);
    }
  }

  function render(items: Array<{ id: string; name: string; status: string; updated?: string }>) {
    if (items.length === 0) {
      target.innerHTML = `<div class="sh-widget"><div class="sh-empty">
        <p class="sh-empty-title">No items</p>
        <p class="sh-empty-desc">Run a sync first.</p>
      </div></div>`;
      return;
    }

    const statusColor = (s: string) =>
      s === 'healthy' ? 'green' : s === 'degraded' ? 'orange' : s === 'down' ? 'red' : 'gray';

    target.innerHTML = `<div class="sh-widget">
      <div class="sh-header">
        <div><div class="sh-header-title">Status Board</div>
        <div class="sh-header-subtitle">${items.length} items</div></div>
      </div>
      <div class="sh-body">
        <table class="sh-table">
          <thead><tr><th>Name</th><th>Status</th><th>Updated</th></tr></thead>
          <tbody>${items.map(i => `<tr>
            <td class="sh-font-medium">${esc(i.name)}</td>
            <td>${badge(i.status, statusColor(i.status))}</td>
            <td class="sh-text-muted">${i.updated ? timeAgo(i.updated) : ''}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>`;
  }

  load();
  return { destroy: () => { target.innerHTML = ''; } };
}
```

**`src/frontend.ts`** - The entry point that exports extension definitions:

```typescript
import { wrapVanillaComponent } from '@shoehorn/addon-sdk/frontend';
import { createWidget } from './widget';

const StatusBoard = wrapVanillaComponent(createWidget as any);

export const widgets = [
  {
    id: 'status-board',
    name: 'Status Board',
    description: 'Shows item status from external API',
    icon: 'Activity',
    defaultSize: { w: 3, h: 2 },
    minSize: { w: 2, h: 2 },
    component: StatusBoard,
  },
];
```

### 8. Write tests (`src/index.test.ts`)

Use `createMockCtx` to test your backend logic without the QuickJS sandbox:

```typescript
import { describe, it, expect } from 'vitest';
import { createMockCtx } from '@shoehorn/addon-sdk/testing';

// Import your functions directly (they reference the global `ctx`,
// so assign the mock to globalThis before calling them)
// For testing, we'll pass ctx explicitly or assign to globalThis.

describe('sync', () => {
  it('should sync items from API to entities', () => {
    const { ctx, logs, httpRequests, entityOps, mockHttpResponse } = createMockCtx({
      config: { api_base_url: 'https://api.example.com' },
      secrets: { api_token: 'test-token' },
    });

    mockHttpResponse(
      (method, url) => method === 'GET' && url.includes('/items'),
      {
        status: 200,
        body: { items: [
          { id: '1', name: 'Service A', status: 'healthy' },
          { id: '2', name: 'Service B', status: 'degraded' },
        ]},
        headers: {},
      },
    );

    // Assign mock ctx to global scope (mirrors the QuickJS runtime)
    (globalThis as any).ctx = ctx;

    // Now call your sync function
    // const result = sync();
    // expect(result.success).toBe(true);
    // expect(result.itemsSynced).toBe(2);

    // Verify HTTP was called correctly
    // expect(httpRequests).toHaveLength(1);
    // expect(httpRequests[0].url).toBe('https://api.example.com/items');
    // expect(httpRequests[0].options?.headers?.Authorization).toBe('Bearer test-token');

    // Verify entities were upserted
    // expect(entityOps).toHaveLength(2);
    // expect(entityOps[0]).toEqual({ op: 'upsert', args: expect.objectContaining({ serviceId: 'my-addon:1' }) });

    // Verify logging
    // expect(logs[0]).toEqual({ level: 'info', message: expect.stringContaining('Starting sync') });
  });

  it('should handle missing config gracefully', () => {
    const { ctx, logs } = createMockCtx({
      config: {},  // No api_base_url
    });

    (globalThis as any).ctx = ctx;

    // const result = sync();
    // expect(result.success).toBe(false);
    // expect(result.message).toContain('not configured');
    // expect(logs.some(l => l.level === 'error')).toBe(true);
  });

  it('should handle API errors', () => {
    const { ctx, mockHttpResponse } = createMockCtx({
      config: { api_base_url: 'https://api.example.com' },
      secrets: { api_token: 'test-token' },
    });

    mockHttpResponse(
      () => true,
      { status: 500, body: { error: 'Internal Server Error' }, headers: {} },
    );

    (globalThis as any).ctx = ctx;

    // const result = sync();
    // expect(result.success).toBe(false);
    // expect(result.message).toContain('500');
  });
});
```

> The test bodies are commented out because they depend on your actual `sync()` function. Uncomment them once you wire up the imports.

### 9. Build, develop, and publish

```bash
# Build once (produces dist/addon.js + dist/frontend.js)
shoehorn addon build

# Or start dev mode (watches for changes and rebuilds automatically)
shoehorn addon dev

# Type-check and test
npm run typecheck   # Verify zero type errors
npm test            # Run unit tests

# Authenticate (needs an API key with "Addon Publisher" preset)
shoehorn auth login --server https://your-instance.example.com --token shp_svc_...

# Publish to your Shoehorn instance
shoehorn addon publish

# Or publish from a specific directory
shoehorn addon publish --dir ./addons/my-addon
```

The CLI reads `manifest.json`, uploads `dist/addon.js` (backend) and `dist/frontend.js` (frontend) to the platform.

**Required API key scopes**: Create a key at **Admin > Security > API Keys** with the **Addon Publisher** preset, which includes:
- `marketplace:write` - publish manifests, upload bundles
- `admin:write` - configure addon secrets (API tokens, credentials)

### 10. Local Testing (without publishing)

You can test your addon locally against a running Shoehorn instance without deploying to a remote server. This uses Docker Compose for the full platform stack.

**Prerequisites**: Shoehorn running locally via `docker compose up -d`.

#### Step 1: Create an API key

Go to **Admin > Security > API Keys** and create a key with the **Addon Publisher** preset (or manually select `marketplace:write` + `admin:write`).

#### Step 2: Authenticate the CLI

```bash
shoehorn auth login --server http://localhost --token shp_svc_...
```

#### Step 3: Build and publish locally

```bash
npm run build                   # Build dist/addon.js + dist/frontend.js
shoehorn addon publish          # Uploads to your local instance
```

#### Step 4: Install and configure via the UI

1. Go to **Admin > Marketplace** and install the addon
2. Go to **Admin > Addons > your-addon** and click **Configure**
3. Enter config values (text fields) and secrets (password fields)
4. Click **Save**

#### Step 5: Test the sync

Either wait for the cron schedule, trigger it via the widget, or call the sync endpoint directly:

```bash
# Trigger sync via the addon's route handler
curl -X POST http://localhost:8080/api/v1/addons/my-addon/sync \
  -H "Authorization: Bearer shp_svc_..."

# Check logs
curl http://localhost:8080/api/v1/addons/my-addon/logs?limit=20 \
  -H "Authorization: Bearer shp_svc_..."

# Check status
curl http://localhost:8080/api/v1/addons/my-addon/status \
  -H "Authorization: Bearer shp_svc_..."
```

#### Dev loop

The fastest iteration cycle:

```bash
npm run build && shoehorn addon publish    # Rebuild + upload
# Then in the UI: click Restart on the addon admin page
# Or via API:
curl -X POST http://localhost:8080/api/v1/marketplace/my-addon/disable \
  -H "Authorization: Bearer shp_svc_..."
curl -X POST http://localhost:8080/api/v1/marketplace/my-addon/enable \
  -H "Authorization: Bearer shp_svc_..."
```

> **Note**: After publishing new code, you must restart the addon (disable + enable) to load the updated bundle into the QuickJS VM. Config and secrets persist across restarts.

---

## CLI Command Reference

All commands use the `shoehorn` CLI. Install it from the [CLI releases](https://github.com/shoehorn-dev/cli/releases).

### Authentication

| Command | Description |
|---------|-------------|
| `shoehorn auth login --server <url> --token <pat>` | Authenticate with a Personal Access Token |
| `shoehorn auth status` | Show current authentication status |
| `shoehorn auth logout` | Clear local credentials |

### Development

| Command | Description |
|---------|-------------|
| `shoehorn addon init <name>` | Scaffold a new addon project (default `--tier scripted`) |
| `shoehorn addon init <name> --tier <tier>` | Scaffold with a specific tier (`declarative`, `scripted`, `full`) |
| `shoehorn addon build` | Build addon (produces `dist/addon.js` + `dist/frontend.js`) |
| `shoehorn addon dev` | Start dev mode with watch and auto-rebuild |
| `shoehorn addon publish` | Publish addon from current directory |
| `shoehorn addon publish --dir <path>` | Publish addon from a specific directory |

### Addon Management

| Command | Description |
|---------|-------------|
| `shoehorn addon list` | List installed addons (alias: `ls`) |
| `shoehorn addon browse` | Browse available addons in the marketplace |
| `shoehorn addon install <slug>` | Install an addon from the marketplace |
| `shoehorn addon uninstall <slug>` | Uninstall an addon |
| `shoehorn addon enable <slug>` | Enable a disabled addon |
| `shoehorn addon disable <slug>` | Disable an addon without uninstalling |
| `shoehorn addon status <slug>` | Show addon runtime status |
| `shoehorn addon logs <slug>` | View addon logs (use `--limit N` to control count) |

---

## Secrets & Configuration

Shoehorn addons use a **declare-then-configure** model. Secrets and config values **never live in your code or git repo**. Here's how it works:

### How secrets flow (nothing in git)

```
 You (developer)                    Platform Admin                  Runtime
 ┌──────────────┐                  ┌──────────────┐               ┌──────────────┐
 │ manifest.json│                  │ Admin UI     │               │ QuickJS VM   │
 │              │                  │              │               │              │
 │ Declares:    │   publish        │ Enters:      │  encrypted    │ Reads:       │
 │ "api_token": │ ─────────────>  │ "sk-abc123"  │ ───AES-256──> │ ctx.secrets  │
 │   type:secret│                  │ for api_token│   .get("api_token")          │
 │              │                  │              │               │ => "sk-abc123"│
 └──────────────┘                  └──────────────┘               └──────────────┘
```

1. **You declare** what config/secrets your addon needs in `manifest.json` (just the schema - key name, label, type)
2. **Admins configure** the actual values through the Shoehorn admin UI after installing the addon
3. **At runtime**, your addon reads values via `ctx.config.get()` and `ctx.secrets.get()`

### What goes where

| Data | Where it's declared | Where the value lives | How addon reads it |
|------|--------------------|-----------------------|-------------------|
| API base URL | `manifest.json` `config` with `type: "text"` | Platform DB (plaintext) | `ctx.config.get('api_base_url')` |
| API token | `manifest.json` `config` with `type: "secret"` | Platform DB (**AES-256-GCM encrypted**) | `ctx.secrets.get('api_token')` |
| Project key | `manifest.json` `config` with `type: "text"` | Platform DB (plaintext) | `ctx.config.get('project_key')` |

### Manifest config declaration (this is safe to commit)

The manifest only contains the **schema** - field names, labels, and whether they're required. No actual values:

```json
{
  "addon": {
    "config": {
      "jira_base_url": {
        "label": "Jira Base URL",
        "type": "text",
        "required": true,
        "placeholder": "https://yourorg.atlassian.net"
      },
      "jira_api_token": {
        "label": "Jira API Token",
        "type": "secret",
        "required": true
      }
    }
  }
}
```

### Security guarantees

| Layer | Protection |
|-------|-----------|
| **Storage** | Secrets encrypted with AES-256-GCM in `addon_secrets` table |
| **Tenant isolation** | RLS policies + `app.current_tenant_id` session variable |
| **Access control** | Addons can only read keys declared in their own manifest (`SecretAllowedKeys`) |
| **Cross-addon isolation** | Each addon only receives its own config/secrets (enforced by runtime) |
| **Audit** | Secret access logged with addon_id + tenant_id + key (never the value) |
| **Read-only** | Addons can only *read* secrets, never set or delete them |

### What NOT to do

```typescript
// NEVER hardcode secrets in your addon code
const API_TOKEN = 'sk-abc123';                    // WRONG - committed to git

// NEVER read from environment variables (QuickJS has no process.env)
const token = process.env.JIRA_TOKEN;             // WRONG - doesn't exist in sandbox

// NEVER put secrets in manifest.json values
{ "config": { "token": { "default": "sk-abc" } }} // WRONG - manifest is public

// DO use the runtime APIs
const token = ctx.secrets.get('api_token');        // CORRECT
const baseUrl = ctx.config.get('jira_base_url');   // CORRECT
```

### Testing with secrets

Use `createMockCtx` to provide test secrets without exposing real values:

```typescript
import { createMockCtx } from '@shoehorn/addon-sdk/testing';

const { ctx } = createMockCtx({
  config: { jira_base_url: 'https://test.atlassian.net' },
  secrets: { jira_api_token: 'test-token-for-mocking' },
});

// Your sync function reads from ctx.secrets.get() - no real tokens needed
(globalThis as any).ctx = ctx;
```

For integration testing against a real API during local development, you can set secrets via the admin API:

```bash
# Set a secret for local testing (admin endpoint, requires auth)
curl -X PUT http://localhost:8080/api/v1/admin/addons/my-addon/secrets \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{"key": "api_token", "value": "your-real-token"}'

# List secret keys (never returns values)
curl http://localhost:8080/api/v1/admin/addons/my-addon/secrets \
  -H "Authorization: Bearer <your-token>"
# => {"keys": ["api_token"]}
```

---

## Architecture Overview

```
                  Shoehorn Platform
                  ┌─────────────────────────────────┐
 manifest.json ──>│  Addon Registry                  │
                  │                                   │
 dist/addon.js ──>│  QuickJS VM (backend sandbox)     │
                  │    ctx.log / ctx.config / ctx.http │
                  │    ctx.entities / ctx.secrets      │
                  │                                   │
 dist/frontend.js>│  Browser (addon loader)           │
                  │    Svelte 5 host app              │
                  │    wrapVanillaComponent bridge     │
                  └─────────────────────────────────┘

Backend code runs in an isolated QuickJS VM per addon.
Frontend code is dynamically imported as ESM by the host app.
The two bundles communicate via REST endpoints under /api/v1/addons/{slug}/*.
```

---

## Runtime Capabilities

### Available now

| API | Permission | Description |
|-----|------------|-------------|
| `ctx.log` | *(always available)* | Structured logging (`info`, `warn`, `error`, `debug`). Logs are visible in Admin > Addons > Logs. |
| `ctx.config` | *(always available)* | Read-only access to text config values set by admins. `ctx.config.get('key')` |
| `ctx.secrets` | `secrets:read` | Read-only access to encrypted secrets (AES-256-GCM). `ctx.secrets.get('key')`, `ctx.secrets.list()` |
| `ctx.http` | `network` permission | Synchronous HTTP client. Requests are restricted to URLs declared in `permissions.network`. Rate-limited. |
| `ctx.entities` | `entities:read`, `entities:write` | Catalog entity CRUD. `list(filter)`, `get(id)`, `upsert(entity)`, `delete(id)` |
| `ctx.addon` | *(always available)* | Addon metadata (read-only). `ctx.addon.id` |
| `btoa()` | *(always available)* | Base64 encoding (Go-native polyfill, handles edge cases correctly) |

### Planned (not yet wired)

These host functions are implemented on the backend but not yet exposed to addons:

| API | Description | Use case |
|-----|-------------|----------|
| `ctx.cache` | Valkey/Redis cache (get/set/delete with TTL) | Caching API responses, deduplication |
| `ctx.events` | Redpanda/Kafka event bus (publish/subscribe) | Emitting events for other services to consume |
| `ctx.db` | Direct PostgreSQL queries (read-only, tenant-scoped) | Custom queries against platform data |
| `ctx.search` | Meilisearch full-text search | Searching indexed platform data |

> These will be added in future releases. If your addon needs one of these capabilities, open an issue or use `ctx.http` to call the platform API as a workaround.

### QuickJS sandbox limitations

The backend runs in a QuickJS sandbox, not Node.js. Key differences:

- **No `async`/`await`** - All host functions (`ctx.http.request`, `ctx.entities.upsert`, etc.) are synchronous
- **No `process.env`** - Use `ctx.config.get()` and `ctx.secrets.get()` instead
- **No `++`/`--` operators** - Use `count = count + 1` (QuickJS runtime quirk)
- **No Node.js APIs** - No `fs`, `path`, `crypto`, `Buffer`, etc.
- **No `fetch()`** - Use `ctx.http.request(method, url, opts)` instead
- **No `setTimeout`/`setInterval`** - Use the `sync.schedule` cron in manifest.json for periodic work
- **Memory limit** - Each addon VM has a memory cap (configurable by platform admin)

---

## Installation

```bash
npm install @shoehorn/addon-sdk
```

## Subpath Imports

The SDK has three entry points (no top-level export):

```typescript
import { ... } from '@shoehorn/addon-sdk/backend'   // Backend types (QuickJS)
import { ... } from '@shoehorn/addon-sdk/frontend'   // Frontend helpers (browser)
import { ... } from '@shoehorn/addon-sdk/testing'     // Mock ctx for unit tests
```

---

## API Reference

### Backend Types

Type definitions for the `ctx` global available in addon backend code (QuickJS sandbox).

```typescript
import type { AddonContext, RouteRequest, RouteResponse, SyncResult } from '@shoehorn/addon-sdk/backend';

// The ctx global is typed automatically via ambient declaration
function handleSync(): SyncResult {
  const apiKey = ctx.secrets.get('api_key');
  const baseUrl = ctx.config.get('base_url');

  ctx.log.info('Starting sync...');

  const resp = ctx.http.request('GET', `${baseUrl}/items`, {
    headers: { 'Authorization': `Bearer ${apiKey}` },
  });

  if (resp.status !== 200) {
    ctx.log.error(`API returned ${resp.status}`);
    return { success: false, message: `HTTP ${resp.status}` };
  }

  const items = (resp.body as { items: Array<{ id: string; name: string }> }).items;

  for (const item of items) {
    ctx.entities.upsert({
      serviceId: `my-addon:${item.id}`,
      name: item.name,
      type: 'service',
    });
  }

  return { success: true, itemsSynced: items.length };
}
```

#### Available Types

| Type | Description |
|------|-------------|
| `AddonContext` | The full `ctx` global shape |
| `AddonLogger` | `ctx.log` methods |
| `AddonConfig` | `ctx.config.get()` |
| `AddonHttp` | `ctx.http.request()` |
| `HttpRequestOptions` | Options for HTTP requests |
| `HttpResponse<T>` | HTTP response shape |
| `AddonEntities` | `ctx.entities` CRUD operations |
| `AddonEntity` | Entity data shape |
| `EntityLink` | Entity link shape |
| `EntityListFilter` | Filter for listing entities |
| `EntityListResult` | Result from entity list |
| `AddonSecrets` | `ctx.secrets` read operations |
| `RouteRequest` | Incoming route handler request |
| `RouteResponse` | Route handler response |
| `SyncResult` | Sync function result |
| `EntityType` | Valid entity type union (`service`, `library`, `website`, `api`, `resource`, `team`, `component`, `system`) |

### Frontend Helpers

#### Styles

CSS classes that match Shoehorn's native widget design. Auto-adapts to dark/light mode via CSS custom properties.

```typescript
import { injectStyles } from '@shoehorn/addon-sdk/frontend';

// Call once at startup - injects sh-* CSS classes
injectStyles();
```

| Class | Description |
|-------|-------------|
| `sh-widget` | Card container (border, shadow, rounded) |
| `sh-header` | Card header with flex layout |
| `sh-header-left` | Header left section with icon + title |
| `sh-header-icon` | Icon container in header |
| `sh-header-title` | 18px semibold title |
| `sh-header-subtitle` | 14px muted subtitle |
| `sh-body` | Scrollable card body |
| `sh-table` | Styled table with sticky headers |
| `sh-table th[data-sort]` | Sortable column header (adds cursor) |
| `sh-badge sh-badge-{color}` | Colored badges (red/orange/yellow/green/blue/gray) |
| `sh-link` | Styled link |
| `sh-btn` | Solid button |
| `sh-btn-ghost` | Ghost/transparent button |
| `sh-input` | Form input field |
| `sh-divider` | Horizontal rule |
| `sh-empty` | Empty state container |
| `sh-empty-title` / `sh-empty-desc` | Empty state text |
| `sh-error` | Error state container |
| `sh-error-title` / `sh-error-desc` | Error state text |
| `sh-skeleton` | Loading skeleton placeholder (animated) |
| `sh-spinner` / `sh-spinner-lg` | Loading spinner (16px / 24px) |
| `sh-text-muted` | Muted text color |
| `sh-text-foreground` | Default text color |
| `sh-text-sm` / `sh-text-xs` | Small text (12px / 11px) |
| `sh-font-medium` | Font weight 500 |
| `sh-truncate` | Truncate with ellipsis (max 300px) |
| `sh-type-bug` / `sh-type-story` / `sh-type-epic` / `sh-type-task` | Issue type colors |

#### Component Wrapper

Wrap vanilla JS component factories into Svelte 5 compatible components:

```typescript
import { wrapVanillaComponent } from '@shoehorn/addon-sdk/frontend';

const MyWidget = wrapVanillaComponent(createMyWidget);
// Use in your frontend.ts exports
```

You can also pass custom prop keys if your component uses non-standard props:

```typescript
const MyWidget = wrapVanillaComponent(createMyWidget, ['entityId', 'entityType', 'customProp']);
```

#### `extractPlainProps(proxy, keys?)`

Standalone utility to read values from a Svelte 5 reactive proxy:

```typescript
import { extractPlainProps } from '@shoehorn/addon-sdk/frontend';

const plain = extractPlainProps(svelteProps, ['entityId', 'config']);
```

#### HTML Utilities

Safe HTML builders that prevent XSS:

```typescript
import { esc, h, badge, link, skeletons, timeAgo } from '@shoehorn/addon-sdk/frontend';

esc(userInput)                              // HTML-escape a string
h('div', { class: 'sh-body' }, 'content')  // Build an element
badge('Active', 'green')                    // <span class="sh-badge sh-badge-green">Active</span>
link('Docs', 'https://...', { external: true })  // <a class="sh-link" target="_blank" ...>
skeletons(5)                                // 5x <div class="sh-skeleton"></div>
timeAgo('2026-03-17T10:30:00Z')            // "2h ago"
```

### Testing

Mock the `ctx` object for unit testing addon logic without the QuickJS sandbox:

```typescript
import { createMockCtx } from '@shoehorn/addon-sdk/testing';

const { ctx, logs, httpRequests, entityOps, mockHttpResponse } = createMockCtx({
  config: { base_url: 'https://api.example.com' },
  secrets: { api_key: 'test-key' },
  entities: [
    { serviceId: 'svc-1', name: 'Existing', type: 'service', createdAt: '', updatedAt: '' },
  ],
});

// Register mock HTTP responses
mockHttpResponse(
  (method, url) => url.includes('/items'),
  { status: 200, body: { items: [] }, headers: {} },
);

// Assign to globalThis to simulate the QuickJS runtime
(globalThis as any).ctx = ctx;

// Call your addon functions, then assert against logs/httpRequests/entityOps
```

---

## SDK Development

```bash
cd sdk
npm install
npm run check   # Type check (no emit)
npm run build   # Compile to dist/
```
