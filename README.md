# @shoehorn-dev/addon-sdk

[![npm](https://img.shields.io/npm/v/@shoehorn-dev/addon-sdk)](https://www.npmjs.com/package/@shoehorn-dev/addon-sdk)

SDK for building Shoehorn addons. Provides TypeScript types, UI styling, component helpers, HTML utilities, and testing mocks.

> The SDK preview in Shoehorn 0.8.0 doesn't load addon UI. Widgets and tabs don't show, and `shoehorn addon publish` doesn't upload `dist/frontend.js`. The backend isn't affected.

## Getting Started

There are two ways to start building an addon:

### Option A: Scaffold with the CLI

```bash
shoehorn addon init my-addon        # defaults to --tier scripted
cd my-addon
npm install
shoehorn addon dev                  # watch mode with auto-rebuild
```

> **Tiers**: `--tier declarative` (config-only, no code), `--tier scripted` (default, runs your backend code), `--tier full` (advanced, custom runtime hooks).

### Option B: Copy a working example

The [`examples/jira-sync`](./examples/jira-sync) directory is a complete, production-ready addon you can use as a starting point. It demonstrates backend sync, config/secrets, route handling, and a dashboard widget.

```bash
cp -r node_modules/@shoehorn-dev/addon-sdk/examples/jira-sync my-addon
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
- **`permissions.network`** - URL patterns the addon can call, each with optional `methods` (all five when left out). Every redirect has to match too. Patterns use `https://`, name a host rather than an IP address, and can put `*` only first in the host (`*.example.com`, not `*.com`) or last in the path (`/api/*`). See [Network Permissions](https://docs.shoehorn.dev/catalog/addon-manifests#network-permissions).
- **`permissions.shoehorn`** - Platform API scopes (`entities:read`, `entities:write`, `secrets:read`, `cache:read`, `cache:write`, `events:publish`, `events:subscribe`, `db:read`, `search:read`, `kv:read`, `kv:write`, `notifications:send`)
- **`sync.schedule`** - Five-field cron expression in UTC, such as `0 6 * * 1-5`, with at least 5 minutes between two runs. See [sync](https://docs.shoehorn.dev/catalog/addon-manifests#sync)
- **`sync.function`** - Exported function name the runtime calls. Shoehorn 0.8.0 refuses a publish whose code doesn't export it
- **`config`** - Admin-configurable settings (shown in the addon settings UI)
- **`limits`** - More memory, time or HTTP requests than the defaults, from Shoehorn 0.8.0: `{ "memoryMb": 128, "routeSeconds": 10, "httpPerMinute": 200 }`. Whoever runs Shoehorn sets the maximum. See [limits](https://docs.shoehorn.dev/catalog/addon-manifests#limits)
- **`frontend.widgets`** / **`frontend.entityTabs`** - UI extension points, not loaded in the SDK preview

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
    "@shoehorn-dev/addon-sdk": "^0.1.0",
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
import type { RouteRequest, RouteResponse, SyncResult } from '@shoehorn-dev/addon-sdk/backend';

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
- **`export` your functions** - The runtime looks for `sync` and `handleRoute` on the global scope. It checks for `handleRoute` and `handleWebhook` when it loads your addon, by running the bundle's top-level code without `ctx`. A call to one your bundle doesn't define gets a `404` and nothing runs
- **`ctx` is global** - No need to import it; the SDK provides ambient types
- **HTTP is synchronous** - `ctx.http.request()` blocks and returns the response, so there's nothing to await
- **Handlers can be `async`** - From Shoehorn 0.8.0 `sync`, `handleRoute` and `handleWebhook` can return a promise. Shoehorn waits for it, up to the run's time limit, and a rejection counts as a failed run. Earlier versions answer with an empty response and lose the error
- **Report a failed sync, don't throw** - Return `{ success: false, message }` when the other system is down or refuses you. From Shoehorn 0.8.0 the run is kept as failed with your message, and the next one still runs. Five scheduled syncs in a row that throw or run out of time switch the addon off
- **A handler can return nothing** - A route or webhook that returns `undefined` or `null` answers `204`. Anything else has to survive `JSON.stringify`: dates become strings, and a `BigInt` or a circular object fails the run
- **The run ends with your answer** - Promises you didn't await still finish. Timers that are still waiting are dropped, with a line in the addon's log
- **Routes run with your addon's credentials** - `handleRoute` can't tell who called, and whoever calls a route sees what your addon's tokens can see. From Shoehorn 0.8.0 calling a route takes the `marketplace:user` role, a role that manages addons, or a key with `marketplace:call` or `marketplace:write`. The same permission covers every method, so keep `GET` routes free of side effects
- **Entity ids start with your slug** - From Shoehorn 0.8.0 an entity your addon writes has an id that starts with the addon's slug and a colon (`my-addon:item-1`), in lowercase letters, digits, hyphens and colons, at most 200 characters. Ids can't be ones the crawler or the Kubernetes agent use, and addons can't write `team` entities: teams come from the identity provider or the admin pages
- **Route headers are a short list** - From Shoehorn 0.8.0 your answer keeps only the `Retry-After`, `Content-Language` and `X-Addon-*` headers you set (up to 20), and is never cached. `req.headers` holds only `accept`, `accept-language`, `content-type`, `user-agent`, `x-request-id` and `x-addon-*` (and `x-webhook-event` in `handleWebhook`)
- **Errors from Shoehorn are short** - When a `ctx.*` call fails on Shoehorn's side, such as a database error, it throws a short message like `get entity failed`; the cause goes to the API log, not to your code

### 7. Write the frontend (`src/frontend.ts` + `src/widget.ts`)

Skip this step for the SDK preview: Shoehorn 0.8.0 doesn't load addon UI.

The frontend is an ESM module loaded by Shoehorn's addon loader. Components are vanilla JS (not Svelte) to avoid runtime conflicts. The SDK provides `wrapVanillaComponent` to make them Svelte 5 compatible.

**`src/widget.ts`** - The widget component:

```typescript
import { injectStyles, esc, skeletons, badge, link, timeAgo } from '@shoehorn-dev/addon-sdk/frontend';
import type { ComponentFactoryOptions } from '@shoehorn-dev/addon-sdk/frontend';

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
import { wrapVanillaComponent } from '@shoehorn-dev/addon-sdk/frontend';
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
import { createMockCtx } from '@shoehorn-dev/addon-sdk/testing';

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

The CLI uploads `manifest.json` and `dist/addon.js` to the platform. From Shoehorn 0.8.0 they go up in one request, and your installation loads the new version straight away. `dist/frontend.js` stays behind, because the SDK preview doesn't load addon UI. Older Shoehorn versions still get it.

When a new version asks for permissions the published one doesn't have, in `permissions.shoehorn` or `permissions.network`, the CLI lists them and asks before it publishes. In CI there's nobody to ask, so name them up front: `shoehorn addon publish --accept-permissions 'entities:write,https://api.example.com/*'`.

**Required API key scopes**: Create a key at **Admin > Security > API Keys** with the **Addon Publisher** preset, which includes:
- `marketplace:admin` - publish manifests, upload bundles
- `admin:write` - configure addon secrets (API tokens, credentials)

From Shoehorn 0.8.0, `marketplace:write` installs and configures addons but doesn't publish them. To publish with your own personal access token, pick the **Addon Publisher** preset when you create it. The token gets `marketplace:admin` but not `admin:write`, and you need the `marketplace:admin` or `tenant:admin` role.

### 10. Local Testing (without publishing)

You can test your addon locally against a running Shoehorn instance without deploying to a remote server. This uses Docker Compose for the full platform stack.

**Prerequisites**: Shoehorn running locally via `docker compose up -d`.

#### Step 1: Create an API key

Go to **Admin > Security > API Keys** and create a key with the **Addon Publisher** preset (or manually select `marketplace:admin` + `admin:write`).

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
| `shoehorn addon sync <slug>` | Run the sync now and print how it went |
| `shoehorn addon runs <slug>` | List the last syncs, with their errors |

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
import { createMockCtx } from '@shoehorn-dev/addon-sdk/testing';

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
                  ┌──────────────────────────────────────────────┐
 manifest.json ──>│  Addon Registry                               │
                  │                                                │
 dist/addon.js ──>│  QuickJS VM (backend sandbox)                  │
                  │    ctx.log / ctx.config / ctx.http              │
                  │    ctx.entities / ctx.secrets / ctx.addon       │
                  │    ctx.state                                    │
                  │    ctx.cache    (Valkey/Redis)                  │
                  │    ctx.events   (Redpanda/Kafka)                │
                  │    ctx.db       (PostgreSQL read-only)          │
                  │    ctx.search   (Meilisearch)                   │
                  │    ctx.kv       (PostgreSQL JSONB)              │
                  │    ctx.notifications (platform push)            │
                  │                                                │
 dist/frontend.js>│  Browser (addon loader)                        │
                  │    Svelte 5 host app                           │
                  │    wrapVanillaComponent bridge                  │
                  └──────────────────────────────────────────────┘

Backend code runs in an isolated QuickJS VM per addon.
Frontend code is dynamically imported as ESM by the host app.
The two bundles communicate via REST endpoints under /api/v1/addons/{slug}/*.

Adapters (cache, events, db, search, kv, notifications) are permission-gated:
they are only injected into the VM when declared in the manifest's permissions.
```

---

## Runtime Capabilities

### Available now

| API | Permission | Description |
|-----|------------|-------------|
| `ctx.log` | *(always available)* | Structured logging (`info`, `warn`, `error`, `debug`). Logs are visible in Admin > Addons > Logs. From Shoehorn 0.8.0 a run may write 1,000 lines and 1 MiB, and an addon 50 lines a second with bursts of 500; a message is cut at 4,096 bytes, and a line keeps up to 20 fields of up to 1,024 bytes each. Your lines reach Shoehorn's own log at Info, with your level in `addon_level`. |
| `ctx.config` | *(always available)* | Read-only access to text config values set by admins. `ctx.config.get('key')` |
| `ctx.secrets` | `secrets:read` | Read-only access to encrypted secrets (AES-256-GCM). `ctx.secrets.get('key')`, `ctx.secrets.list()` |
| `ctx.http` | `network` permission | Synchronous HTTP client. Requests and the redirects they follow are limited to the URLs and methods in `permissions.network`. [Rate-limited](#large-syncs). |
| `ctx.entities` | `entities:read`, `entities:write` | Catalog entity CRUD. `list(filter)`, `get(id)`, `upsert(entity)`, `upsertMany(entities)`, `delete(id)`. `upsertMany` needs Shoehorn 0.8.0. |
| `ctx.state` | *(always available)* | What the addon remembers between runs: `get(key)`, `set(key, value)`, `delete(key)`. Up to 100 keys of up to 64 KB of JSON each, deleted when the addon is uninstalled. Not encrypted, so keep credentials in secrets. Needs Shoehorn 0.8.0. |
| `ctx.addon` | *(always available)* | Addon metadata (read-only). `ctx.addon.id` |
| `btoa()` | *(always available)* | Base64 encoding (Go-native polyfill, handles edge cases correctly) |

### Adapters (optional, permission-gated)

These adapters are available on `ctx` when the addon declares the corresponding permission scope in the manifest. They are `undefined` if the permission is not declared.

| API | Description | Permission | Use case |
|-----|-------------|------------|----------|
| `ctx.cache` | Valkey/Redis cache (get/set/delete with TTL) | `cache:read`, `cache:write` | Caching API responses, deduplication |
| `ctx.events` | Redpanda/Kafka event bus (publish/subscribe) | `events:publish`, `events:subscribe` | Emitting events, reacting to platform changes |
| `ctx.db` | PostgreSQL queries (read-only, tenant-scoped) | `db:read` | Custom queries against platform data |
| `ctx.search` | Meilisearch full-text search | `search:read` | Searching indexed platform data |
| `ctx.kv` | Persistent key-value store (PostgreSQL JSONB) | `kv:read`, `kv:write` | Sync cursors, addon state, per-entity data |
| `ctx.notifications` | Platform notification sender | `notifications:send` | Alerting users on SLA breaches, deployments |

```typescript
// Cache example
const cached = ctx.cache?.get<MyData>("api-result");
if (!cached) {
  const resp = ctx.http.request<MyData>("GET", "https://api.example.com/data");
  ctx.cache?.set("api-result", resp.body, 300); // 5 min TTL
}

// KV store example (persistent, no TTL)
const cursor = ctx.kv?.get<string>("sync-cursor") ?? "0";
// ... sync from cursor ...
ctx.kv?.set("sync-cursor", newCursor);

// Events example
ctx.events?.publish("deployments", { service: "api", version: "1.2.3" });

// DB example (read-only, parameterized queries)
const result = ctx.db?.query("SELECT id, name FROM services WHERE owner = $1", ["team-a"]);

// Search example
const hits = ctx.search?.search("entities", "payment", { filter: "type = 'service'", limit: 20 });

// Notifications example
ctx.notifications?.send("user-123", "SLA Breach", "Response time > 500ms", { level: "warning" });
```

### Large syncs

A scheduled sync gets 30 seconds. From Shoehorn 0.8.0, a call over the rate limit waits for its turn instead of failing:

| Calls | Limit |
|-------|-------|
| `ctx.http.request` | 120 a minute, 12 at once. `limits.httpPerMinute` in the manifest asks for more. |
| `ctx.entities.*` | 1,200 a minute, 200 at once. `upsertMany` counts one for each entity it creates or changes, and one when nothing changed. |
| `ctx.state.*` | 1,200 a minute, 200 at once |

When a call's turn would come after the run's time limit, it throws an error that starts with `rate limit reached`. Catch it, or the run counts as a crash.

If the source has more than one run can take, save how far you got and go on from there in the next run:

```typescript
export function sync(): SyncResult {
  let page = ctx.state.get<number>("next-page") ?? 0;
  let written = 0;
  let refused = 0;
  const stopAt = Date.now() + 20_000; // leave room for the last page

  while (Date.now() < stopAt) {
    const items = fetchPage(page); // your ctx.http.request call
    const result = ctx.entities.upsertMany(items.map(toEntity)); // at most 100
    for (const f of result.failed) ctx.log.warn("entity refused", { id: f.serviceId, reason: f.error });
    written = written + result.created + result.updated;
    refused = refused + result.failed.length;

    page = items.length < 100 ? 0 : page + 1; // 0 starts over next time
    ctx.state.set("next-page", page);
    if (page === 0) break;
  }

  return { success: refused === 0, itemsSynced: written };
}
```

An entity that can't be written doesn't stop the others in its batch, and one that hasn't changed isn't written again.

### QuickJS sandbox limitations

The backend runs in a QuickJS sandbox, not Node.js. Key differences:

- **`ctx` calls are synchronous** - `ctx.http.request`, `ctx.entities.upsert` and the rest return their result directly. `async`/`await` works in your own code and in your handlers (from Shoehorn 0.8.0)
- **No `process.env`** - Use `ctx.config.get()` and `ctx.secrets.get()` instead
- **No `++`/`--` operators** - Use `count = count + 1` (QuickJS runtime quirk)
- **No Node.js APIs** - No `fs`, `path`, `crypto`, `Buffer`, etc.
- **No `fetch()`** - Use `ctx.http.request(method, url, opts)` instead
- **Timers only run while your handler does** - `setTimeout` works if you await it. Use the `sync.schedule` cron in manifest.json for periodic work
- **Memory limit** - A run gets 64 MB. Ask for more with `limits.memoryMb` in the manifest (from Shoehorn 0.8.0)

---

## Installation

```bash
npm install @shoehorn-dev/addon-sdk
```

## Subpath Imports

The SDK has three entry points (no top-level export):

```typescript
import { ... } from '@shoehorn-dev/addon-sdk/backend'   // Backend types (QuickJS)
import { ... } from '@shoehorn-dev/addon-sdk/frontend'   // Frontend helpers (browser)
import { ... } from '@shoehorn-dev/addon-sdk/testing'     // Mock ctx for unit tests
```

---

## API Reference

### Backend Types

Type definitions for the `ctx` global available in addon backend code (QuickJS sandbox).

```typescript
import type { AddonContext, RouteRequest, RouteResponse, SyncResult } from '@shoehorn-dev/addon-sdk/backend';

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

**Core:**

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
| `AddonMetadata` | `ctx.addon` read-only metadata |
| `RouteRequest` | Incoming route handler request |
| `RouteResponse` | Route handler response |
| `SyncResult` | Sync function result |
| `EntityType` | Valid entity type union (`service`, `library`, `website`, `api`, `resource`, `team`, `component`, `system`) |

**Adapters:**

| Type | Description |
|------|-------------|
| `AddonCache` | `ctx.cache` — ephemeral cache (get/set/delete/has with TTL) |
| `AddonEvents` | `ctx.events` — event bus (publish/subscribe) |
| `AddonEvent` | Event payload shape (topic, key, payload, timestamp) |
| `EventHandler` | Callback for `ctx.events.subscribe()` |
| `AddonDb` | `ctx.db` — read-only SQL queries |
| `DbQueryResult` | Query result (rows + rowCount) |
| `AddonSearch` | `ctx.search` — full-text search |
| `SearchResult` | Search result (hits + totalHits) |
| `SearchHit` | Single search match (id, score, fields) |
| `SearchOptions` | Search parameters (limit, offset, filter, sort) |
| `AddonKv` | `ctx.kv` — persistent key-value store |
| `AddonNotifications` | `ctx.notifications` — notification sender |
| `NotificationLevel` | `'info' \| 'warning' \| 'error'` |
| `NotificationOptions` | Notification options (level, url, entityId) |

### Frontend Helpers

Not supported in the SDK preview: Shoehorn 0.8.0 doesn't load addon UI.

#### Styles

CSS classes that match Shoehorn's native widget design. Auto-adapts to dark/light mode via CSS custom properties.

```typescript
import { injectStyles } from '@shoehorn-dev/addon-sdk/frontend';

// Call once at startup - injects sh-* CSS classes
injectStyles();
```

**Layout & Card:**

| Class | Description |
|-------|-------------|
| `sh-widget` | Card container (border, shadow, rounded) |
| `sh-header` / `sh-header-left` / `sh-header-icon` | Card header with flex layout |
| `sh-header-title` / `sh-header-subtitle` | Header text (18px semibold / 14px muted) |
| `sh-body` | Scrollable card body |
| `sh-table` / `sh-table th[data-sort]` | Styled table with sticky headers, sortable columns |
| `sh-divider` | Horizontal rule |

**Buttons:**

| Class | Description |
|-------|-------------|
| `sh-btn` | Default button (muted background) |
| `sh-btn-primary` | Primary button (blue) |
| `sh-btn-destructive` | Destructive button (red) |
| `sh-btn-outline` | Outline button (bordered) |
| `sh-btn-ghost` | Ghost/transparent button |
| `sh-btn-sm` / `sh-btn-lg` / `sh-btn-icon` | Button sizes (32px / 40px / 36x36 icon) |

**Inline Elements:**

| Class | Description |
|-------|-------------|
| `sh-badge sh-badge-{color}` | Colored badges (red/orange/yellow/green/blue/gray) |
| `sh-link` | Styled link |
| `sh-tag` / `sh-tag-remove` | Removable tag/chip (pill-shaped) |

**Form Controls:**

| Class | Description |
|-------|-------------|
| `sh-label` | Form label (14px medium) |
| `sh-input` | Text input field |
| `sh-select` | Dropdown select (with chevron) |
| `sh-textarea` | Multi-line text input |
| `sh-checkbox` / `sh-radio` | Checkbox and radio inputs |
| `sh-toggle` / `sh-toggle-on` | Toggle switch (pill-shaped) |
| `sh-form-group` | Vertical form field wrapper |
| `sh-form-hint` / `sh-form-error` | Help text / error message (11px) |
| `sh-input-group` / `sh-input-addon` | Input with prefix/suffix addon |

**Navigation:**

| Class | Description |
|-------|-------------|
| `sh-tabs` / `sh-tab` / `sh-tab-active` | Segmented tab bar (pill style) |
| `sh-breadcrumbs` / `sh-breadcrumb` / `sh-breadcrumb-current` | Breadcrumb navigation |
| `sh-pagination` / `sh-page-btn` / `sh-page-btn-active` | Pagination controls |

**Data Display:**

| Class | Description |
|-------|-------------|
| `sh-avatar` / `sh-avatar-sm` / `sh-avatar-lg` | Avatar (32/24/40px, rounded-15%) |
| `sh-kv-list` / `sh-kv-key` / `sh-kv-value` | Key-value pair grid |
| `sh-stat` / `sh-stat-value` / `sh-stat-label` | Stat/metric card |
| `sh-stat-delta-up` / `sh-stat-delta-down` | Delta indicator (green/red) |

**Feedback:**

| Class | Description |
|-------|-------------|
| `sh-alert sh-alert-{info,warning,error,success}` | Alert boxes with color variants |
| `sh-alert-title` / `sh-alert-desc` | Alert text |
| `sh-progress` / `sh-progress-bar` / `sh-progress-sm` | Progress bar (8px / 4px) |

**States & Loading:**

| Class | Description |
|-------|-------------|
| `sh-empty` / `sh-empty-title` / `sh-empty-desc` | Empty state container |
| `sh-error` / `sh-error-title` / `sh-error-desc` | Error state container |
| `sh-skeleton` | Loading skeleton placeholder (animated) |
| `sh-spinner` / `sh-spinner-lg` | Loading spinner (16px / 24px) |

**Overlays:**

| Class | Description |
|-------|-------------|
| `sh-overlay` | Modal backdrop (fixed, semi-transparent) |
| `sh-dialog` / `sh-dialog-title` / `sh-dialog-desc` / `sh-dialog-footer` | Modal dialog |
| `sh-tooltip` | CSS-only tooltip (via `data-tooltip` attribute) |
| `sh-dropdown` / `sh-dropdown-item` / `sh-dropdown-separator` | Dropdown menu |

**Text Utilities:**

| Class | Description |
|-------|-------------|
| `sh-text-muted` / `sh-text-foreground` / `sh-text-primary` / `sh-text-destructive` | Text colors |
| `sh-text-sm` / `sh-text-xs` / `sh-text-lg` | Text sizes (12/11/18px) |
| `sh-font-medium` / `sh-font-semibold` / `sh-font-bold` | Font weights (500/600/700) |
| `sh-truncate` | Truncate with ellipsis (max 300px) |
| `sh-text-center` / `sh-text-right` / `sh-text-left` | Text alignment |
| `sh-type-bug` / `sh-type-story` / `sh-type-epic` / `sh-type-task` | Issue type colors |

**Layout Utilities:**

| Class | Description |
|-------|-------------|
| `sh-flex` / `sh-flex-col` / `sh-flex-wrap` / `sh-flex-1` | Flex container variants |
| `sh-items-center` / `sh-items-start` / `sh-items-end` | Align items |
| `sh-justify-center` / `sh-justify-between` / `sh-justify-end` | Justify content |
| `sh-gap-{1..8}` | Gap utilities (4px increments) |
| `sh-grid` / `sh-grid-{2,3,4}` | Grid layouts |
| `sh-p-{0..6}` / `sh-px-{2,4}` / `sh-py-{2,4}` | Padding |
| `sh-m-0` / `sh-mt-{1,2,4}` / `sh-mb-{2,4}` / `sh-ml-auto` | Margin |
| `sh-w-full` / `sh-h-full` / `sh-max-w-{sm,md,lg}` | Sizing |
| `sh-rounded` / `sh-rounded-full` / `sh-border` / `sh-shadow-sm` | Decoration |
| `sh-overflow-hidden` / `sh-overflow-auto` / `sh-hidden` / `sh-sr-only` | Visibility

#### Component Wrapper

Wrap vanilla JS component factories into Svelte 5 compatible components:

```typescript
import { wrapVanillaComponent } from '@shoehorn-dev/addon-sdk/frontend';

const MyWidget = wrapVanillaComponent(createMyWidget);
// Use in your frontend.ts exports
```

Component factories must be synchronous. Start async work inside the factory
and render a loading state while it completes; returning a Promise from the
factory is treated as a load failure. Props are extracted once at mount time,
so components that need to react to later host prop changes should manage that
state explicitly in their own DOM/event code.

You can also pass custom prop keys if your component uses non-standard props:

```typescript
const MyWidget = wrapVanillaComponent(createMyWidget, ['entityId', 'entityType', 'customProp']);
```

#### `extractPlainProps(proxy, keys?)`

Standalone utility to read values from a Svelte 5 reactive proxy:

```typescript
import { extractPlainProps } from '@shoehorn-dev/addon-sdk/frontend';

const plain = extractPlainProps(svelteProps, ['entityId', 'config']);
```

#### HTML Utilities

HTML helpers for escaping user content and building addon markup:

```typescript
import { esc, h, badge, link, skeletons, timeAgo } from '@shoehorn-dev/addon-sdk/frontend';

esc(userInput)                              // HTML-escape a string
h('div', { class: 'sh-body' }, esc(userInput))  // Build an element; escape user content in children
badge('Active', 'green')                    // <span class="sh-badge sh-badge-green">Active</span>
link('Docs', 'https://...', { external: true })  // <a class="sh-link" target="_blank" ...>
skeletons(5)                                // 5x <div class="sh-skeleton"></div>
timeAgo('2026-03-17T10:30:00Z')            // "2h ago"
```

`h()` validates tag and attribute names and escapes attribute values, but it
does not escape children. Pass user-controlled child text through `esc()` first.

### Testing

Mock the `ctx` object for unit testing addon logic without the QuickJS sandbox.

The mock always injects **all adapters** (cache, events, db, search, kv, notifications) regardless of permissions, so your tests can exercise them without manifest configuration.

```typescript
import { createMockCtx } from '@shoehorn-dev/addon-sdk/testing';

const {
  ctx,
  logs, httpRequests, entityOps,       // core captures
  cacheOps, eventOps, dbOps,           // adapter captures
  searchOps, kvOps, notificationOps,
  mockHttpResponse, mockDbResult, mockSearchResult,
} = createMockCtx({
  config: { base_url: 'https://api.example.com' },
  secrets: { api_key: 'test-key' },
  entities: [
    { serviceId: 'svc-1', name: 'Existing', type: 'service', createdAt: '', updatedAt: '' },
  ],
  cache: { 'cached-key': { data: 'from-cache' } },  // seed the cache
  state: { 'next-page': 3 },                         // what ctx.state holds from earlier runs
  kv: { 'sync-cursor': '2026-01-01' },               // seed the KV store
});

// Mock HTTP responses
mockHttpResponse(
  (method, url) => url.includes('/items'),
  { status: 200, body: { items: [] }, headers: {} },
);

// Mock DB query results
mockDbResult(
  (sql) => sql.includes('services'),
  { rows: [{ id: 'svc-1', name: 'API' }], rowCount: 1 },
);

// Mock search results
mockSearchResult(
  (index, query) => index === 'entities',
  { hits: [{ id: 'svc-1', score: 1.0, fields: { name: 'API' } }], totalHits: 1, query: 'api' },
);

// Assign to globalThis to simulate the QuickJS runtime
(globalThis as any).ctx = ctx;

// Call your addon functions, then assert:
// expect(cacheOps).toContainEqual({ op: 'get', key: 'cached-key' });
// expect(kvOps).toContainEqual({ op: 'set', key: 'sync-cursor', value: '2026-03-22' });
// expect(notificationOps).toHaveLength(1);
```

#### Available capture arrays

| Array | Captures |
|-------|----------|
| `logs` | All `ctx.log.*()` calls |
| `httpRequests` | All `ctx.http.request()` calls |
| `entityOps` | All `ctx.entities.*()` calls |
| `stateOps` | All `ctx.state.*()` calls |
| `cacheOps` | All `ctx.cache.*()` calls |
| `eventOps` | All `ctx.events.*()` calls |
| `dbOps` | All `ctx.db.query()` calls |
| `searchOps` | All `ctx.search.search()` calls |
| `kvOps` | All `ctx.kv.*()` calls |
| `notificationOps` | All `ctx.notifications.*()` calls |

#### Mock matchers

| Method | Matches |
|--------|---------|
| `mockHttpResponse(matcher, response)` | HTTP requests by method + URL |
| `mockHttpError(matcher, error)` | HTTP requests (throws error) |
| `mockDbResult(matcher, result)` | DB queries by SQL string |
| `mockSearchResult(matcher, result)` | Search queries by index + query |

#### Reset helpers

- `reset()` — clears all capture arrays, keeps matchers and store data
- `resetAll()` — clears everything: captures, matchers, entity/state/cache/kv stores

---

## SDK Development

```bash
cd sdk
npm install
npm run check   # Type check (no emit)
npm run build   # Compile to dist/
```
