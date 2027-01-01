# @shoehorn-dev/addon-sdk

[![JSR](https://jsr.io/badges/@shoehorn-dev/addon-sdk)](https://jsr.io/@shoehorn-dev/addon-sdk)

SDK for building Shoehorn addons. Provides TypeScript types, UI styling, component helpers, HTML utilities, and testing mocks.

> The SDK preview in Shoehorn 0.8.0 doesn't load addon UI. Widgets and tabs don't show, and `shoehorn addon publish` doesn't upload `dist/frontend.js`. The backend isn't affected.

## Getting Started

Start a new addon with the Shoehorn CLI:

```bash
shoehorn addon init my-addon        # --tier declarative makes an addon without code
cd my-addon
npm install
npm test                            # the test the project comes with
shoehorn addon dev                  # rebuilds on every change, until Ctrl+C
shoehorn addon publish              # sends it to your Shoehorn
```

The project works as it is: a manifest, code with one route and a sync, a test on the SDK's mock, and the build setup. Its type check leaves out the DOM and Node, so `fetch` or `process` in addon code is an error before it is a failed run. `AGENTS.md` gives a coding assistant the same ground and points it at [`ADDON_GUIDE.md`](./ADDON_GUIDE.md), which ships in this package.

After publishing, give the addon its settings and secrets: see [Set up an addon without the UI](#set-up-an-addon-without-the-ui).

### A complete example

[`examples/jira-sync`](https://github.com/shoehorn-dev/shoehorn-sdk/tree/main/examples/jira-sync) is a whole addon to read next to your own: a sync, config and secrets, and routes.

---

### Walkthrough: building an addon step by step

The rest of this guide walks through each file. `shoehorn addon init` writes the backend ones for you. The project structure looks like this:

```
my-addon/
  manifest.json
  package.json
  tsconfig.json
  esbuild.config.mjs
  .gitignore
  .npmrc              # Where npm finds the SDK
  src/
    index.ts          # Backend entry (runs in QuickJS sandbox)
    index.test.ts     # Unit tests
```

> **No `.env` files needed.** Config values and secrets are set in Shoehorn once the addon is published, in the admin UI or with the CLI. They aren't part of the build. See [Secrets & Configuration](#secrets--configuration).

### 1. The project's files

`.gitignore` keeps build output out of version control:

```gitignore
node_modules/
dist/
*.tgz
```

`.npmrc` tells npm where the SDK is. It's on [JSR](https://jsr.io/@shoehorn-dev/addon-sdk), not on npm's own registry. Commit this file:

```ini
@jsr:registry=https://npm.jsr.io
```

### 2. Create `manifest.json`

Every addon needs a manifest that declares its metadata, permissions, and extension points.

```json
{
  "$schema": "./node_modules/@shoehorn-dev/addon-sdk/manifest.schema.json",
  "schemaVersion": 1,
  "kind": "addon",
  "metadata": {
    "slug": "my-addon",
    "name": "My Addon",
    "version": "0.1.0",
    "description": "Example addon that syncs data from an external API.",
    "author": { "name": "Your Name" },
    "category": "integrations",
    "tier": "free",
    "minShoehornVersion": "0.8.0"
  },
  "addon": {
    "tier": "scripted",
    "runtime": "quickjs",
    "permissions": {
      "network": [{ "url": "https://api.example.com/*" }],
      "shoehorn": ["entities:read", "entities:write"]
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
        "required": true,
        "hosts": ["api.example.com"]
      }
    }
  }
}
```

Key fields:
- **`$schema`** - Where your editor finds the manifest's schema, which ships with the SDK. With it the editor completes field names and marks a wrong one as you type. Shoehorn doesn't store it
- **`metadata.minShoehornVersion`** - The oldest Shoehorn the addon runs on. An older one refuses to publish, install or load it. See [Compatibility](#compatibility)
- **`permissions.network`** - URL patterns the addon can call, each with optional `methods` (all five when left out). Every redirect has to match too. Patterns use `https://`, name a host rather than an IP address, and can put `*` only first in the host (`*.example.com`, not `*.com`) or last in the path (`/api/*`). See [Network Permissions](https://docs.shoehorn.dev/catalog/addon-manifests#network-permissions).
- **`permissions.shoehorn`** - Platform API scopes (`entities:read`, `entities:write`, `entities:own`, `docs:write`, `secrets:read`). Shoehorn 0.8.0 refuses a publish that asks for a scope it doesn't have
- **`sync.schedule`** - Five-field cron expression in UTC, such as `0 6 * * 1-5`, with at least 5 minutes between two runs. See [sync](https://docs.shoehorn.dev/catalog/addon-manifests#sync)
- **`sync.function`** - Exported function name the runtime calls. Shoehorn 0.8.0 refuses a publish whose code doesn't export it
- **`config`** - Admin-configurable settings (shown in the addon settings UI). A field's name has letters (a to z), digits, dots, hyphens and underscores
- **`hosts`** on a secret - Where Shoehorn sends it. Your code never sees the value. See [Keep a secret out of your code](#keep-a-secret-out-of-your-code)
- **`limits`** - More memory, time or HTTP requests than the defaults, from Shoehorn 0.8.0: `{ "memoryMb": 128, "routeSeconds": 10, "httpPerMinute": 200 }`. Whoever runs Shoehorn sets the maximum. See [limits](https://docs.shoehorn.dev/catalog/addon-manifests#limits)
- **`frontend.widgets`** / **`frontend.entityTabs`** - UI extension points, not loaded in the SDK preview

From Shoehorn 0.8.0 a publish refuses a manifest with a field Shoehorn doesn't know, and names every one with its path:

```
addon.permisions isn't a manifest field. Did you mean addon.permissions?
```

Fields that used to be accepted and did nothing are refused too, each with its reason: `addon.routes`, `addon.webhook`, `addon.maxBundleSize`, the runtime `wasm`, and `default`, `options` and the type `select` on a config field. A config field is `text` or `secret`. `shoehorn addon validate` runs the same checks without publishing.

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
    "@shoehorn-dev/addon-sdk": "npm:@jsr/shoehorn-dev__addon-sdk@^0.8.0",
    "esbuild": "^0.28.0",
    "typescript": "^5.9.0",
    "vitest": "^4.1.0"
  }
}
```

The SDK's version follows Shoehorn's: `^0.8.0` is the SDK for Shoehorn 0.8. The `npm:@jsr/...` part is how npm installs a JSR package. In your code the SDK is `@shoehorn-dev/addon-sdk`.

### 4. Create `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ES2020",
    "moduleResolution": "bundler",
    "lib": ["ES2020"],
    "types": [],
    "strict": true,
    "noEmit": true,
    "resolveJsonModule": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  },
  "files": ["node_modules/@shoehorn-dev/addon-sdk/globals.d.ts"],
  "include": ["src"]
}
```

`files` names the SDK's `globals.d.ts`, which declares `ctx` and the few other globals the sandbox has. Without that line TypeScript doesn't know `ctx`.

`lib` without the DOM and an empty `types` keep browser and Node APIs out of the type check, because the sandbox has neither. A project that also has a frontend entry needs the DOM for that file, in a second `tsconfig`. `examples/jira-sync` has both: `tsconfig.json` for the backend and its tests, `tsconfig.frontend.json` for the rest, and `npm run typecheck` runs the two.

### 5. Create `esbuild.config.mjs`

The backend bundle, as `shoehorn addon init` writes it:

```javascript
import { build, context } from 'esbuild';

const watch = process.argv.includes('--watch');

// Shoehorn runs the bundle as one script in a QuickJS sandbox and calls the functions it finds on
// the global object. The iife format and the footer put what src/index.ts exports there.
const options = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  outfile: 'dist/addon.js',
  format: 'iife',
  globalName: '__addon__',
  footer: { js: 'if(typeof __addon__!=="undefined"){for(var k in __addon__)globalThis[k]=__addon__[k];}' },
  target: 'es2020',
  platform: 'neutral',
  minify: !watch,
  logLevel: 'info',
};

if (watch) {
  // Rebuilds dist/addon.js on every change, until you stop it with Ctrl+C. A build that fails
  // removes the bundle, so you can't publish the one from before the mistake.
  // Not named ctx: in an addon's own code that is Shoehorn's API.
  const watcher = await context(options);
  await watcher.watch();
} else {
  await build(options);
}
```

`build()` under `--watch` would build once and let the script end. Watching is `context()` and `watch()`.

### 6. Write the backend (`src/index.ts`)

The backend runs in a QuickJS sandbox. The runtime provides a global `ctx` object with logging, config, HTTP, entities, and secrets. The SDK's `globals.d.ts` has its type, and `tsconfig.json` names that file.

```typescript
import type { RouteRequest, RouteResponse, SyncResult } from '@shoehorn-dev/addon-sdk/backend';

// --- Sync function (called on schedule by the runtime) ---

export function sync(): SyncResult {
  const baseUrl = ctx.config.get('api_base_url');

  if (!baseUrl) {
    ctx.log.error('api_base_url not configured');
    return { success: false, message: 'api_base_url not configured' };
  }

  ctx.log.info('Starting sync from ' + baseUrl);

  const resp = ctx.http.request('GET', baseUrl + '/items', {
    secretHeaders: { Authorization: { secret: 'api_token', prefix: 'Bearer ' } },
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

  if (!baseUrl) {
    return { status: 200, body: { items: [], error: 'not configured' } };
  }

  try {
    const resp = ctx.http.request('GET', baseUrl + '/items', {
      secretHeaders: { Authorization: { secret: 'api_token', prefix: 'Bearer ' } },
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
- **`ctx.config.get()` for text fields, `secretHeaders` for secrets** - Name the secret's `hosts` in the manifest and the header it goes in here, and Shoehorn sends it. `ctx.config.get()` answers `""` for a secret. When the value has to go somewhere other than a header, leave out `hosts`, ask for `secrets:read` and read it with `ctx.secrets.get()`
- **Every call starts over** - Shoehorn runs the whole bundle again for each route request, webhook delivery and sync. A variable at the top of the file is new every time: what has to last goes in `ctx.state`
- **No `ctx` at the top of the file** - Top-level code also runs when the addon is published or loaded, to find its handlers, and there is no `ctx` then. A bundle that uses `ctx` there is refused with an error that names the line. Use it inside your handlers
- **Strict mode** - The bundle runs as one script in strict mode, not as a module
- **`export` your functions** - The runtime looks for `sync` and `handleRoute` on the global scope. It checks for `handleRoute`, `handleWebhook` and `handleRead` when it loads your addon, by running the bundle's top-level code without `ctx`. A call to one your bundle doesn't define gets a `404` and nothing runs
- **`ctx` is global** - No need to import it. Its type comes from the SDK's `globals.d.ts`, which `tsconfig.json` names
- **HTTP is synchronous** - `ctx.http.request()` blocks and returns the response, so there's nothing to await
- **Handlers can be `async`** - From Shoehorn 0.8.0 `sync`, `handleRoute`, `handleWebhook` and `handleRead` can return a promise. Shoehorn waits for it, up to the run's time limit, and a rejection counts as a failed run. Earlier versions answer with an empty response and lose the error
- **Report a failed sync, don't throw** - Return `{ success: false, message }` when the other system is down or refuses you. From Shoehorn 0.8.0 the run is kept as failed with your message, and the next one still runs. Five scheduled syncs in a row that throw or run out of time switch the addon off
- **A handler can return nothing** - A route or webhook that returns `undefined` or `null` answers `204`. Anything else has to survive `JSON.stringify`: dates become strings, and a `BigInt` or a circular object fails the run
- **The run ends with your answer** - Promises you didn't await still finish. Timers that are still waiting are dropped, with a line in the addon's log
- **Routes run with your addon's credentials** - `handleRoute` can't tell who called, and whoever calls a route sees what your addon's tokens can see. From Shoehorn 0.8.0 calling a route takes the `marketplace:user` role, a role that manages addons, or a key with `marketplace:call` or `marketplace:write`. Routes take `GET`, `POST`, `PUT` and `DELETE`, all under that one permission; no other method reaches your code. Keep `GET` routes free of side effects. `request.query` has one value for each name: when a parameter is repeated, the first one counts. `GET /status`, `/logs` and `/frontend.js` are Shoehorn's own and never reach `handleRoute`
- **Entity ids start with your slug** - From Shoehorn 0.8.0 an entity your addon writes has an id that starts with the addon's slug and a colon (`my-addon:item-1`), in lowercase letters, digits, hyphens and colons, at most 200 characters. Ids can't be ones the crawler or the Kubernetes agent use, and addons can't write `team` entities: teams come from the identity provider or the admin pages
- **Route headers are a short list** - From Shoehorn 0.8.0 your answer keeps only the `Retry-After`, `Content-Language` and `X-Addon-*` headers you set (up to 20), and is never cached. `req.headers` holds only `accept`, `accept-language`, `content-type`, `user-agent`, `x-request-id` and `x-addon-*` (and `x-webhook-event` in `handleWebhook`)
- **A webhook is one more handler** - Define `handleWebhook` and a sender can deliver to it. See [Webhooks](#webhooks)
- **Errors from Shoehorn are short** - When a `ctx.*` call fails on Shoehorn's side, such as a database error, it throws a short message like `get entity failed`; the cause goes to the API log, not to your code

### 7. Write the frontend (`src/frontend.ts` + `src/widget.ts`)

Skip this step for the SDK preview: Shoehorn 0.8.0 doesn't load addon UI, and `shoehorn addon init` doesn't write these two files.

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

Use `createMockCtx` to test your backend logic without the QuickJS sandbox. Pass it your manifest, and it refuses what Shoehorn would refuse: a URL the manifest doesn't list, a call without its scope, an entity id that doesn't start with your slug.

These test the `sync` and `handleRoute` of step 6. `shoehorn addon init` writes the same kind of file for the code it starts you with:

```typescript
import { describe, expect, it } from 'vitest';
import type { AddonContext } from '@shoehorn-dev/addon-sdk/backend';
import { createMockCtx, type MockCtxResult } from '@shoehorn-dev/addon-sdk/testing';
import manifest from '../manifest.json';
import { handleRoute, sync } from './index.js';

// Your code reads the global `ctx`, as it does in Shoehorn. Each test starts with a new one.
function useMock(config: Record<string, string>): MockCtxResult {
  const mock = createMockCtx({ manifest, config, secrets: { api_token: 'test-token' } });
  (globalThis as { ctx?: AddonContext }).ctx = mock.ctx;
  return mock;
}

describe('sync', () => {
  it('writes an entity for each item', () => {
    const { mockHttpResponse, httpRequests, entityOps } = useMock({ api_base_url: 'https://api.example.com' });
    mockHttpResponse((method, url) => method === 'GET' && url === 'https://api.example.com/items', {
      status: 200,
      headers: {},
      body: {
        items: [
          { id: '1', name: 'Service A', status: 'healthy' },
          { id: '2', name: 'Service B', status: 'degraded' },
        ],
      },
    });

    expect(sync()).toEqual({ success: true, itemsSynced: 2 });

    expect(httpRequests).toHaveLength(1);
    expect(httpRequests[0].sent.headers.authorization).toBe('Bearer test-token');
    expect(entityOps).toHaveLength(2);
    expect(entityOps[0]).toEqual({ op: 'upsert', args: expect.objectContaining({ serviceId: 'my-addon:1' }) });
  });

  it('reports a missing setting, and sends nothing', () => {
    const { logs, httpRequests } = useMock({});

    expect(sync()).toEqual({ success: false, message: 'api_base_url not configured' });
    expect(logs.some((line) => line.level === 'error')).toBe(true);
    expect(httpRequests).toHaveLength(0);
  });

  it('reports an API that fails', () => {
    const { mockHttpResponse, entityOps } = useMock({ api_base_url: 'https://api.example.com' });
    mockHttpResponse(() => true, { status: 500, headers: {}, body: { error: 'Internal Server Error' } });

    expect(sync()).toEqual({ success: false, message: 'HTTP 500' });
    expect(entityOps).toHaveLength(0);
  });
});

describe('handleRoute', () => {
  it('answers /ping', () => {
    useMock({});

    expect(handleRoute({ method: 'GET', path: '/ping', query: {}, headers: {} })).toEqual({ status: 200, body: { message: 'pong' } });
  });

  it("answers 404 for a path it doesn't serve", () => {
    useMock({});

    expect(handleRoute({ method: 'GET', path: '/nothing-here', query: {}, headers: {} }).status).toBe(404);
  });
});
```

The manifest is imported, not read with `node:fs`: the project's type check leaves Node out, test files included.

### 9. Build, develop, and publish

```bash
# Build once (produces dist/addon.js)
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

The CLI uploads `manifest.json` and `dist/addon.js` to the platform. From Shoehorn 0.8.0 they go up in one request. A first publish installs the addon, and a later one loads the new version into your installation straight away: there is no restart step. Other API replicas follow within seconds: see [Addons on several API replicas](https://docs.shoehorn.dev/features/marketplace#addons-on-several-api-replicas). A `dist/frontend.js` stays behind, because the SDK preview doesn't load addon UI. Older Shoehorn versions still get it.

When a new version asks for permissions the published one doesn't have, in `permissions.shoehorn` or `permissions.network`, the CLI lists them and asks before it publishes. In CI there's nobody to ask, so name them up front: `shoehorn addon publish --accept-permissions 'entities:write,https://api.example.com/*'`.

**The key**: create one at **Admin > Governance > API Keys** with the **Addon Publisher** preset. It has two scopes:
- `marketplace:admin` publishes. It also covers what `marketplace:write` allows: installing, settings, secrets and running a sync
- `admin:write` is there for Shoehorn before 0.8.0, which needs it to set secrets

From Shoehorn 0.8.0, `marketplace:write` alone installs and configures addons but doesn't publish them. To publish with your own personal access token, pick the **Addon Publisher** preset when you create it. The token gets `marketplace:admin` but not `admin:write`, and you need the `marketplace:admin` or `tenant:admin` role.

### 10. Try it on a Shoehorn

The tests of step 8 need no Shoehorn. To see the addon run, publish it to a Shoehorn that isn't your production one.

#### Publish

```bash
shoehorn auth login --server https://your-test-instance.example.com --token shp_svc_...
shoehorn addon validate         # says what publish would say, and stores nothing
shoehorn addon publish          # stores it, installs it and loads it
```

#### Settings and secrets

Open **Admin > Addons** and pick your addon. Fill in **Settings** and click **Save**: text fields are config, password fields are secrets. The CLI does the same:

```bash
shoehorn addon config my-addon --set api_base_url=https://api.example.com
shoehorn addon secret set my-addon api_token      # asks for the value
```

#### Run the sync

Click **Sync now** on the addon's page, or run it from the terminal:

```bash
shoehorn addon sync my-addon     # runs it now, and exits with an error when it fails
shoehorn addon runs my-addon     # the last syncs, and how each one failed
shoehorn addon logs my-addon     # the newest lines your code logged
shoehorn addon status my-addon
```

A sync run by hand answers `409` with `SYNC_TOO_SOON` within 45 seconds of the last one, unless that one threw or reported a failure, and `409` with `NO_SYNC` for an addon whose manifest has no `sync`. The schedule keeps running on its own.

#### Call a route

```bash
curl https://your-test-instance.example.com/api/v1/addons/my-addon/ping \
  -H "Authorization: Bearer shp_svc_..."
```

#### Change and publish again

```bash
shoehorn addon dev                # in one terminal: rebuilds on every change
shoehorn addon publish            # in another: the new version is loaded when this returns
```

Config and secrets stay as they are. A version that asks for more permissions has to name them: `--accept-permissions`.

---

## Set up an addon without the UI

Everything after the build works from a terminal, which is what a pipeline needs. The token needs `marketplace:admin` to publish and `marketplace:write` for the rest. The **Addon Publisher** preset has both.

```bash
export SHOEHORN_TOKEN=shp_svc_...
shoehorn auth login --server https://your-instance.example.com

shoehorn addon validate                 # says what publish would say, and stores nothing
shoehorn addon publish                  # stores it, installs it and loads it

shoehorn addon config my-addon --set base_url=https://tracker.example.com
printf '%s' "$TRACKER_TOKEN" | shoehorn addon secret set my-addon api_token

shoehorn addon sync my-addon            # exits with an error when the sync fails
shoehorn addon runs my-addon            # the last syncs, and how each one failed
```

`secret set` reads the value from standard input, which keeps it out of your shell history. At a terminal, leave the pipe out and it asks for the value.

When a new version asks for a permission the published one doesn't have, name it: `shoehorn addon publish --accept-permissions 'secrets:read'`.

A failed run says how it failed. `threw, PERMISSION_DENIED` in the `REASON` column means your code threw and the error was Shoehorn refusing a call, such as reading a secret when the manifest doesn't ask for `secrets:read`.

The same steps over REST:

| Step | Call |
|------|------|
| Publish | `POST /api/v1/marketplace/publish`, multipart: `manifest`, `backend`, and one `acceptPermissions` for each added permission |
| Settings | `PUT /api/v1/marketplace/{slug}/config` with `{"config": {"base_url": "..."}}`. It replaces the whole config: send every key. `shoehorn addon config --set` reads the config first and changes one |
| Secret | `PUT /api/v1/marketplace/{slug}/secrets` with `{"key": "api_token", "value": "..."}` |
| Sync now | `POST /api/v1/marketplace/{slug}/sync`. `409 NO_SYNC` when the manifest has no `sync` |
| Last runs | `GET /api/v1/marketplace/{slug}/runs` |
| Logs | `GET /api/v1/addons/{slug}/logs?limit=20`: the newest lines of the API pod that answers, 100 at most |
| Uninstall | `DELETE /api/v1/marketplace/{slug}/uninstall` |

### What an AI assistant sees

An addon can't add tools or data of its own to Shoehorn's MCP server. An assistant sees two things:

- The addon: `{"from":"addon","where":{"slug":"my-addon"}}` returns its status, its schedule, when it last synced and how that ended.
- The entities it wrote: `{"from":"entity","where":{"source":"addon:my-addon"}}`.

Entity names and descriptions reach the assistant marked as untrusted text. Write there what a person would want to read, never instructions.

Not sure an addon is the right tool? [Build an addon or build outside](https://docs.shoehorn.dev/features/building-on-shoehorn) compares it with a script, a CI job and MCP.

---

## CLI Command Reference

All commands use the `shoehorn` CLI. Install it from the [CLI releases](https://github.com/shoehorn-dev/shoehorn-cli/releases).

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
| `shoehorn addon init <name> --tier <tier>` | Scaffold with a specific tier (`declarative`, `scripted`) |
| `shoehorn addon init <name> --sdk <path>` | Scaffold against an SDK on disk, a folder or a tarball, in place of the one on JSR |
| `shoehorn addon build` | Build the addon (produces `dist/addon.js`) |
| `shoehorn addon dev` | Rebuild on every change, until Ctrl+C |
| `shoehorn addon validate` | Check `manifest.json`, and `dist/addon.js` if it's built, as publishing would, and store nothing. Needs Shoehorn 0.8.0 |
| `shoehorn addon publish` | Publish addon from current directory |
| `shoehorn addon publish --dir <path>` | Publish addon from a specific directory |
| `shoehorn addon publish --accept-permissions <list>` | Publish a version that asks for more permissions, without being asked |

### Addon Management

| Command | Description |
|---------|-------------|
| `shoehorn addon list` | List installed addons (alias: `ls`) |
| `shoehorn addon browse` | Browse available addons in the marketplace |
| `shoehorn addon install <slug>` | Install an addon from the marketplace |
| `shoehorn addon uninstall <slug>` | Uninstall an addon. Asks first; `--yes` skips the question |
| `shoehorn addon enable <slug>` | Enable a disabled addon |
| `shoehorn addon disable <slug>` | Disable an addon without uninstalling |
| `shoehorn addon retire <slug>` | Take an addon out of the marketplace. It keeps running where it is installed. Needs Shoehorn 0.8.0 |
| `shoehorn addon restore <slug>` | Bring a retired addon back |
| `shoehorn addon status <slug>` | Show addon runtime status |
| `shoehorn addon logs <slug>` | The newest lines the addon logged. `--limit N` for fewer than the 100 a pod keeps; needs Shoehorn 0.8.0 to take effect |
| `shoehorn addon reload` | Load every enabled addon again, after you fixed why one shows `not_loaded` |
| `shoehorn addon sync <slug>` | Run the sync now and print how it went |
| `shoehorn addon runs <slug>` | List the last syncs, with their errors. `--limit N`, up to 50 |
| `shoehorn addon config <slug>` | Show the addon's settings. `--set key=value` changes one, `--file config.json` several |
| `shoehorn addon secret set <slug> <key>` | Set a secret. Asks for the value at a terminal, reads standard input in a script |
| `shoehorn addon secret list <slug>` | List secret key names, never values |
| `shoehorn addon secret delete <slug> <key>` | Delete a secret |

---

## Secrets & Configuration

Shoehorn addons use a **declare-then-configure** model. Secrets and config values **never live in your code or git repo**. Here's how it works:

### How secrets flow (nothing in git)

```
 You (developer)                    Platform Admin                  Runtime
 ┌──────────────┐                  ┌──────────────┐               ┌──────────────┐
 │ manifest.json│                  │ Admin UI     │               │ QuickJS VM   │
 │              │                  │              │               │              │
 │ Declares:    │   publish        │ Enters:      │  encrypted    │ Names it in  │
 │ "api_token": │ ─────────────>  │ "sk-abc123"  │ ───AES-256──> │ secretHeaders│
 │   type:secret│                  │ for api_token│               │ and Shoehorn │
 │   hosts      │                  │              │               │ sends it     │
 └──────────────┘                  └──────────────┘               └──────────────┘
```

1. **You declare** what config/secrets your addon needs in `manifest.json` (just the schema - key name, label, type)
2. **Admins configure** the actual values after installing the addon: in the Shoehorn admin UI, with `shoehorn addon config` and `shoehorn addon secret set`, or through the API
3. **At runtime**, your addon reads settings with `ctx.config.get()` and names a secret in `secretHeaders`. Shoehorn puts the value in the request

### What goes where

| Data | Where it's declared | Where the value lives | How addon reads it |
|------|--------------------|-----------------------|-------------------|
| API base URL | `manifest.json` `config` with `type: "text"` | Platform DB (plaintext) | `ctx.config.get('api_base_url')` |
| API token | `manifest.json` `config` with `type: "secret"` | Platform DB (**AES-256-GCM encrypted**) | It doesn't: [`secretHeaders`](#keep-a-secret-out-of-your-code) sends it. Without `hosts`, `ctx.secrets.get('api_token')` |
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
        "required": true,
        "hosts": ["*.atlassian.net"]
      }
    }
  }
}
```

### Keep a secret out of your code

*Needs Shoehorn 0.8.0.* Name the hosts a secret is for, and Shoehorn sends it only there:

```json
"api_token": { "label": "API token", "type": "secret", "required": true, "hosts": ["api.example.com"] }
```

Your code says which header it goes in, and never sees the value:

```typescript
ctx.http.request('GET', 'https://api.example.com/items', {
  secretHeaders: { Authorization: { secret: 'api_token', prefix: 'Bearer ' } },
});
```

Use `{ secret }` for the bare value, `{ secret, prefix }` for text before it, and `{ secret, username }` for basic authentication. `permissions.network` has to allow the host too.

- `ctx.secrets.get()` throws `PERMISSION_DENIED` for such a secret, and a request to another host does too. You don't need `secrets:read` to send it.
- The request throws `NOT_FOUND` when nobody has set the secret yet. Catch it to say which one is missing.
- The header's name has to say it holds a credential, such as `Authorization`, `X-Api-Key` or `PRIVATE-TOKEN`.
- A redirect to a host outside `hosts` goes without the header.
- Publishing asks to accept `secret:api_token api.example.com`, and asks again when a version adds a host. One that removes `hosts` or the field asks for `secret:api_token without hosts`.

A secret that checks a service's webhooks has `webhook` in place of `hosts`: see [Webhooks](#webhooks).

Use `ctx.secrets.get()` only when the value has to go somewhere other than a header, such as a request body or a signature you compute.

### Security guarantees

| Layer | Protection |
|-------|-----------|
| **Storage** | Secrets encrypted with AES-256-GCM in `addon_secrets` table |
| **Tenant isolation** | RLS policies + `app.current_tenant_id` session variable |
| **Declared keys** | From Shoehorn 0.8.0, a publish that adds a secret field asks for `secret:<key>`. Reading a key the manifest doesn't declare still answers, with a warning in the addon's log |
| **Hosts** | A secret with `hosts` goes only to those hosts, and your code can't read it. From Shoehorn 0.8.0 |
| **Webhooks** | Shoehorn checks a signed webhook with a secret that has `webhook`, before your code runs. Your code can't read that secret. From Shoehorn 0.8.0 |
| **Cross-addon isolation** | Each addon only receives its own config/secrets (enforced by runtime) |
| **Audit** | Secret access logged with addon_id + tenant_id + key (never the value), once for each key in a run |
| **Read-only** | Addons can only *read* secrets, never set or delete them |

### What NOT to do

```typescript
// NEVER hardcode secrets in your addon code
const API_TOKEN = 'sk-abc123';                    // WRONG - committed to git

// NEVER read from environment variables (QuickJS has no process.env)
const token = process.env.JIRA_TOKEN;             // WRONG - doesn't exist in sandbox

// NEVER put a secret's value in manifest.json
{ "config": { "token": { "placeholder": "sk-abc123" } }} // WRONG - the manifest is public

// DO use the runtime APIs
secretHeaders: { Authorization: { secret: 'api_token', prefix: 'Bearer ' } } // BEST - give the secret its hosts
const token = ctx.secrets.get('api_token');        // CORRECT - for a secret without hosts
const baseUrl = ctx.config.get('jira_base_url');   // CORRECT
```

### Testing with secrets

Use `createMockCtx` to provide test secrets without exposing real values:

```typescript
import { createMockCtx } from '@shoehorn-dev/addon-sdk/testing';

const { ctx } = createMockCtx({
  manifest,  // manifest.json, parsed
  config: { jira_base_url: 'https://test.atlassian.net' },
  secrets: { jira_api_token: 'test-token-for-mocking' },
});

// secretHeaders sends the test token - no real one needed
(globalThis as any).ctx = ctx;
```

To run against the real API on a test Shoehorn, set the secret there. `shoehorn addon secret set` does it, and so does the API, with a key that has `marketplace:write`:

```bash
# Set a secret
curl -X PUT https://your-test-instance.example.com/api/v1/marketplace/my-addon/secrets \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{"key": "api_token", "value": "your-real-token"}'

# List secret keys (never returns values)
curl https://your-test-instance.example.com/api/v1/marketplace/my-addon/secrets \
  -H "Authorization: Bearer <your-token>"
# => {"keys": ["api_token"]}
```

Shoehorn before 0.8.0 has these two calls at `/api/v1/admin/addons/{slug}/secrets`, with `admin:write`. That path still answers, and goes away at 1.0.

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
                  │    ctx.docs / ctx.state                         │
                  │                                                │
 dist/frontend.js>│  Browser (addon loader)                        │
                  │    not loaded in the SDK preview               │
                  └──────────────────────────────────────────────┘

Every call runs the backend bundle in a new QuickJS VM of its own.
Callers reach it over REST, under /api/v1/addons/{slug}/*.
```

---

## Runtime Capabilities

### Available now

| API | Permission | Description |
|-----|------------|-------------|
| `ctx.log` | *(always available)* | Structured logging (`info`, `warn`, `error`, `debug`). The newest 100 lines show under **Recent Logs** on the addon's admin page, with level and message, and in `shoehorn addon logs`, which shows a line's fields too. From Shoehorn 0.8.0 a run may write 1,000 lines and 1 MiB, and an addon 50 lines a second with bursts of 500; a message is cut at 4,096 bytes, and a line keeps up to 20 fields of up to 1,024 bytes each. Your lines also reach Shoehorn's own log, fields included: at Info, or at Debug for `ctx.log.debug`, with your level in `addon_level`. Logging never throws: fields that can't be written as JSON, such as an object that holds itself, are left out and the line is still logged. |
| `ctx.config` | *(always available)* | Read-only access to text config values set by admins. `ctx.config.get('key')` |
| `ctx.secrets` | `secrets:read` | Read-only access to encrypted secrets (AES-256-GCM). `ctx.secrets.get('key')`, `ctx.secrets.list()`. A secret that isn't set reads as `""`, and one with `hosts` [can't be read](#keep-a-secret-out-of-your-code). [Rate-limited](#large-syncs) from Shoehorn 0.8.0. |
| `ctx.http` | `network` permission | Synchronous HTTP client. Requests and the redirects they follow are limited to the URLs and methods in `permissions.network`. [Rate-limited](#limits). |
| `ctx.entities` | `entities:read`, `entities:write`, `entities:own` | Catalog entity CRUD. `entities:own` makes the `owner` you write count: see [Owners](#owners). `list(filter)`, `listMine(page)`, `get(id)`, `upsert(entity)`, `upsertMany(entities)`, `delete(id)`. `listMine` and `upsertMany` need Shoehorn 0.8.0. |
| `ctx.docs` | `docs:write` | Documents for search and agents: `upsertMany(documents)`, `listMine(page)`, `delete(id)`. Everyone who can sign in can read them. See [Documents](#documents). Needs Shoehorn 0.8.0. |
| `ctx.state` | *(always available)* | What the addon remembers between runs: `get(key)`, `set(key, value)`, `update(key, change)`, `delete(key)`. Up to 100 keys of up to 64 KB of JSON each, deleted when the addon is uninstalled. Not encrypted, so keep credentials in secrets. Needs Shoehorn 0.8.0. |
| `ctx.addon` | *(always available)* | The addon's `id`, `version` and `tier`, read-only. Version and tier are empty before Shoehorn 0.8.0. |
| `ctx.shoehorn` | *(always available)* | The Shoehorn that runs the addon: `ctx.shoehorn.version`, as in `0.8.1`. Needs Shoehorn 0.8.0; an older one has no `ctx.shoehorn`. See [Compatibility](#compatibility). |
| `btoa()`, `atob()` | *(always available)* | Base64 of a string's UTF-8 bytes, and back. `atob()` needs Shoehorn 0.8.0 and throws when the bytes aren't text. |
| `console.log()` | *(always available)* | Writes to the addon's log at Info. The other `console` methods don't exist. |

### What the calls return

These are the answers from Shoehorn 0.8.0:

| Call | Answer |
|------|--------|
| `ctx.entities.get(id)` | `{ entity }`, with `null` when there is no such entity |
| `ctx.entities.list(filter)` | `{ entities, total }`, with an empty array when nothing matches |
| `ctx.entities.listMine({ after, limit })` | `{ entities, next }`: what your addon wrote, in the order of the ids. `next` is the `after` of the next page, and `null` on the last one |
| `ctx.entities.upsert(entity)` | `{ entity, status }`, where the status is `created`, `updated` or `unchanged` |
| `ctx.entities.delete(id)` | `{ status: "deleted" }`. Throws when there is no such entity |
| `ctx.docs.upsertMany(documents)` | `{ created, updated, unchanged, failed }`, as `ctx.entities.upsertMany` answers |
| `ctx.docs.listMine({ after, limit })` | `{ documents, next }`: the `id`, `title`, `url` and `updatedAt` of what your addon wrote, in the order of the ids |
| `ctx.docs.delete(id)` | `{ status: "deleted" }`. Throws when your addon has no such document |
| `ctx.http.request(...)` | `{ status, headers, body }`, with lower-cased header names: `headers["retry-after"]` |

`ctx.http.request` takes `body` (a string), `headers` and `timeout` (seconds, 30 at most). From 0.8.0 it throws when it can't use one of them, and sends nothing:

- An object as `body` throws. Use `JSON.stringify()`, and set `Content-Type` yourself.
- Numbers and booleans in `headers` are sent as text. `null` throws, which catches a token that isn't there. A header set to `undefined` is left out.
- An option it doesn't know, such as `timeoutMs`, puts a warning in the addon's log. The request is still sent.
- A `timeout` over 30 is lowered to 30. The request is still sent.

The answer's `body` is parsed when it is valid JSON, whatever its `Content-Type` says. Anything else arrives as text. An answer over 1 MB throws `RESPONSE_TOO_LARGE` and nothing of it arrives. When a page of results can be that large, catch the code and ask for fewer at a time: the example halves its page when a request fails.

`upsert` and `upsertMany` save the whole entity. A field you leave out is cleared, so an entity saved without its `tags` loses them. To change one field, start from what `get()` answers.

A field Shoehorn doesn't know is refused with its name: `tag` instead of `tags` fails with `VALIDATION`, on an entity and on a filter. In `upsertMany` that entity comes back in `failed`, and the others are saved.

`list()` leaves out cloud entities that are marked end-of-life. `get()` still returns them.

Before 0.8.0, `upsert` and `delete` answered `"ok"`, a missing entity was `undefined`, and an empty list had no `entities`. An addon that also runs on an older Shoehorn should test with `if (!entity)` and `entities ?? []`. Header names came as `Retry-After`. That spelling still answers, but `Object.keys(headers)` lists only the lower-cased one.

### Owners

To make a team the owner of an entity your addon writes, ask for `entities:own` next to `entities:write` in the manifest and set `owner` to the team's slug. The entity is then listed under that team in the web app and over MCP, and `ctx.entities.list({ owner })` finds it. An admin approves the scope when you publish.

An `owner` is a label when no team has that slug, or when the addon doesn't have the scope. `get()` still gives it back. Shoehorn checks again each time you write the entity, also when nothing on it changed. A team someone creates later owns the entity after your addon writes it again, and a deleted team stops owning it then. If your sync skips entities that didn't change, their owners aren't checked either.

Slugs are compared exactly, so `Payments` isn't `payments`. In a test, pass the teams that exist to the mock: `createMockCtx({ manifest, teams: ['payments'] })`.

### Documents

`ctx.docs` puts pages from another system into Shoehorn: a wiki, runbooks, the READMEs of a Git host. People find them in search and on the Docs tab of the entities and teams they name. An agent reads them over MCP. Ask for `docs:write` in the manifest.

```typescript
const { failed } = ctx.docs.upsertMany([{
  id: '98310',                      // the page's id where it comes from
  title: 'Payments at night',
  body: markdown,                   // Markdown, up to 256 KB
  url: 'https://wiki.example.com/pages/98310',
  updatedAt: '2026-12-30T10:00:00Z', // when it changed at the source
  category: 'runbook',              // this and the rest is optional
  entities: ['payments-api'],       // ids of catalog entities
  teams: ['payments'],              // slugs of teams
  tags: ['oncall'],
}]);
for (const f of failed) ctx.log.warn('page refused', { id: f.id, reason: f.error });
```

**Everyone who can sign in to Shoehorn can read what you write.** Shoehorn doesn't know who may open the page at its source. Leave out private spaces, and use a token that reads only what everyone may see.

- A search result opens the page at its `url`. Shoehorn doesn't show the text itself.
- The body is Markdown. Shoehorn doesn't convert HTML, so do that in your addon, or ask the API for Markdown if it has it.
- The whole document is saved. A field you leave out is cleared.
- An id only has to be unique within your addon, so it takes no prefix.
- A page over a limit comes back in `failed`. It's never cut.
- A new page can be found a few seconds after the call. Someone who repeats a search they just ran can get the answer from before for up to 30 seconds.
- Uninstalling the addon deletes its documents, from search too.

Most pages don't change between two syncs. Compare `updatedAt` before you fetch one:

```typescript
/** When each page we have last changed, by id. */
function knownPages(): Map<string, string | null> {
  const known = new Map<string, string | null>();
  let after: string | undefined;
  do {
    const page = ctx.docs.listMine({ after, limit: LIMITS.docListMax });
    for (const doc of page.documents) known.set(doc.id, doc.updatedAt);
    after = page.next ?? undefined;
  } while (after !== undefined);
  return known;
}

const known = knownPages();
const changed = pages.filter(page => known.get(page.id) !== new Date(page.changed).toISOString());
```

`updatedAt` comes back in UTC with milliseconds, as `toISOString()` writes it. To delete what is gone from the source, go through `listMine()` as [Remove what is gone](#remove-what-is-gone) does for entities, with the same check on an empty answer.

Shoehorn before 0.8.0 has no `ctx.docs`.

### Errors

From Shoehorn 0.8.0, every error a `ctx` call throws has a `code`. Compare the code. The message is for people and may change between versions.

| Code | What happened | Try again? |
|------|---------------|------------|
| `VALIDATION` | The call is wrong: a type, a value, a size, a key | No |
| `PERMISSION_DENIED` | Your manifest doesn't allow it, the entity belongs to another source, or whoever runs Shoehorn doesn't allow that host | No |
| `NOT_FOUND` | What the call names isn't there, such as an entity or a document you delete | No |
| `RATE_LIMITED` | The call's turn comes after this run's time limit | In the next run |
| `UPSTREAM` | The request went out and failed: DNS, the connection, a timeout, too many redirects | It may help |
| `RESPONSE_TOO_LARGE` | The answer came and is over 1 MB, or doesn't fit in the run's memory once it is parsed | No. Ask for less, such as a smaller page |
| `CONFLICT` | Other runs kept changing the `ctx.state` key you update. Nothing was written | It may help |
| `INTERNAL` | Shoehorn failed | It may help. A sync that lets it through doesn't count toward switching the addon off |

```typescript
import { ErrorCode, isAddonError } from '@shoehorn-dev/addon-sdk/backend';

try {
  ctx.http.request('GET', url);
} catch (e) {
  if (isAddonError(e) && e.code === ErrorCode.UPSTREAM) {
    return { success: false, message: "The API didn't answer" };
  }
  throw e;
}
```

A status the API answers with, such as 404 or 500, isn't an error: `request()` returns it. Each entry of `failed` in what `upsertMany()` returns has a `code` as well.

A later Shoehorn may add codes, and your addon meets them without being built again. `isAddonError()` is `true` for any error with a code, also one this SDK doesn't list, and `e.code` is typed as text. Handle the codes you know and rethrow the rest. An error your own code throws has no code, and neither has one from a Shoehorn before 0.8.0: `isAddonError()` gives `false` for both. If you put a `code` in capitals on your own errors, it is `true` for those too.

When a sync doesn't catch an error, the run fails and keeps the error's code. `shoehorn addon runs` shows it as `threw, UPSTREAM`, and Shoehorn's MCP shows the same to everyone who may see the addon. The message goes only to people who manage addons. Rethrow what you can't handle, and the code says what kind of failure it was.

A wrong type in an argument is a `VALIDATION` error that names the argument, such as `ctx.entities.get: id has to be a string, got number`.

### Limits

Every limit Shoehorn puts on an addon is exported as `LIMITS`. The comment on each one says what happens when your addon reaches it, so your editor shows it on hover:

```typescript
import { LIMITS } from '@shoehorn-dev/addon-sdk/backend';

LIMITS.routeSeconds; // 5: one route, webhook or read, unless the manifest asks for another
LIMITS.syncSeconds;  // 30: one sync
LIMITS.entityBatch;  // 100: entities in one upsertMany

for (let i = 0; i < entities.length; i += LIMITS.entityBatch) {
  ctx.entities.upsertMany(entities.slice(i, i + LIMITS.entityBatch));
}
```

The values are Shoehorn's own. Its tests hold each one to the code that enforces it, and the test mock uses the same list. [Addon limits](https://docs.shoehorn.dev/features/addon-limits) has all of them on one page.

Three things end a run early, and each has a reason. Whoever called a route or asked a read gets it with the `502`, and a sync's run keeps it:

| Reason | What happened | Can your code catch it |
|--------|---------------|------------------------|
| `threw` | Your code threw, or a `ctx` call threw and nothing caught it. Running out of memory is one of these | Yes, with `try` and `catch` |
| `timed_out` | The run reached its time limit, and Shoehorn stopped it where it was | No |
| `crashed` | The JavaScript engine failed: recursion went too deep, or data was nested too deeply | No |

A sync that returns `success: false` has the reason `reported`, and never counts against the addon.

### Large syncs

A scheduled sync gets 30 seconds. From Shoehorn 0.8.0, a call over the rate limit waits for its turn instead of failing:

| Calls | Limit |
|-------|-------|
| `ctx.http.request` | 120 a minute, and the first 12 go without waiting. `limits.httpPerMinute` in the manifest asks for more. |
| `ctx.entities.*` and `ctx.docs.*`, together | 1,200 a minute, and the first 200 go without waiting. `upsertMany` counts one for each entity or document it creates or changes, and one when nothing changed. |
| `ctx.state.*` | 1,200 a minute, and the first 200 go without waiting |
| `ctx.secrets.*` | 1,200 a minute, and the first 200 go without waiting. Read a secret once in a run and keep it in a variable |

When a call's turn would come after the run's time limit, it throws an error with the code `RATE_LIMITED`. Catch it and stop for this run. Uncaught, the sync fails as `threw, RATE_LIMITED`, and five of those in a row switch the addon off.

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

**How long a first import takes.** One run creates about 800 entities at most, and makes about 70 requests with the default `httpPerMinute`. An import of 10,000 entities takes at least 13 runs, which is an hour on a five-minute schedule. To get there sooner, start the runs yourself with `shoehorn addon sync`: the next one can start 45 seconds after the last one started. Later syncs are quicker, because a batch where nothing changed counts as one call.

#### Remove what is gone

Once a pass has read everything, delete the entities the source no longer has. `listMine()` goes through what your addon wrote, and nothing is skipped when entities are written or deleted meanwhile:

```typescript
/** seen: the ids of everything this pass read. False when the run has no time left. */
function removeWhatIsGone(seen: Set<string>, stopAt: number): boolean {
  if (seen.size === 0 && ctx.entities.listMine({ limit: 1 }).entities.length > 0) {
    throw new Error('The source lists nothing'); // report it: see below
  }
  let after: string | undefined;
  try {
    do {
      const page = ctx.entities.listMine({ after, limit: LIMITS.entityListMax });
      for (const entity of page.entities) {
        if (seen.has(entity.serviceId)) continue;
        if (Date.now() > stopAt) return false;
        ctx.entities.delete(entity.serviceId);
      }
      after = page.next ?? undefined;
    } while (after !== undefined);
    return true;
  } catch (e) {
    if (isAddonError(e) && e.code === ErrorCode.RATE_LIMITED) return false;
    throw e;
  }
}
```

Keep the first check. Many APIs answer with an empty list, and no error, when a token loses its access. Without the check, one such answer empties your part of the catalog. If the API answers that way between two pages as well, as Jira Cloud does, also ask for the signed-in account and for the project itself before you delete anything. The project alone isn't enough, because a public one answers without a valid token. Catch the error in your sync and return `{ success: false, message }`, so an admin can read it.

When the function answers `false`, return `{ success: true }` and let the next sync remove the rest. One run removes about 800 entities at most.

#### Who sees what you import

Everyone who can see the catalog sees every entity your addon writes, and everyone who can sign in can read every document. Shoehorn doesn't know who may see it in the other system. Say so in your addon's README, and use a token that reads only what everyone may see.

### Webhooks

An addon that defines `handleWebhook` takes deliveries at `POST /api/v1/webhooks/addons/{slug}`:

```typescript
import type { WebhookRequest, WebhookResponse } from '@shoehorn-dev/addon-sdk/backend';

export function handleWebhook(req: WebhookRequest): WebhookResponse | void {
  if (req.event !== 'issue.updated' || req.body === undefined) return; // answers 204
  const issue = JSON.parse(req.body) as { id: string };
  ctx.state.set('changed:' + issue.id, true);
  return { status: 202, body: { queued: issue.id } };
}
```

A webhook and a sync can run at the same moment. When both change the same key, use `update()`: it reads the value, lets your function change it, and starts again when another run was first.

```typescript
ctx.state.update<string[]>('queue', ids => [...(ids ?? []), issue.id]);
```

- **The sender needs a Shoehorn key**, unless it signs its webhooks (below). A delivery is authorized like a route call: a key with `marketplace:call`, sent as `Authorization: Bearer`.
- **`req.event`** is the delivery's `X-Webhook-Event` header, and `""` without one.
- **`req.body`** is the body as text, up to 1 MB. Parse it yourself. A delivery without a body has no `body`.
- **`req.headers`** is the short list a route gets, and `x-webhook-event`.
- **The answer** keeps your `status` and `body`. A webhook's answer keeps none of your headers, and a `3xx` or `1xx` status becomes `200`. Return nothing and the sender gets `204`.
- An addon without `handleWebhook` answers `404` with the code `ADDON_NO_HANDLER`. A handler has the time and memory a route has, and five failures in a row don't switch the addon off: only scheduled syncs count.

The manifest needs nothing for this. Defining the function is enough.

A failed delivery isn't in `shoehorn addon runs`, which lists syncs. The sender gets a `502`, and `shoehorn addon logs` has a line with the error, along with what your code logged.

#### Services that sign

*Needs Shoehorn 0.8.0.* GitHub, GitLab, Stripe and services that follow [Standard Webhooks](https://www.standardwebhooks.com) sign what they send. Name the sender on a secret, and Shoehorn checks each delivery before your handler runs:

```json
"webhook_secret": { "label": "Webhook secret", "type": "secret", "webhook": "github" }
```

`webhook` is `github`, `gitlab`, `stripe` or `standard`. The service delivers to `/api/v1/webhooks/addons/{slug}/signed` and needs no Shoehorn key. `shoehorn addon status` shows the address.

```typescript
export function handleWebhook(req: WebhookRequest): WebhookResponse | void {
  if (req.sender !== 'github' || req.event !== 'push' || req.body === undefined) return;
  const push = JSON.parse(req.body) as { repository: { full_name: string } };
  ctx.state.set('changed:' + push.repository.full_name, true);
}
```

- **`req.sender`** is set only when Shoehorn checked the signature. A delivery with a Shoehorn key has none, so check it when your addon takes both.
- **`req.event`** is the sender's name for the event. Stripe and Standard Webhooks have it in the body, and `req.event` is `""`.
- **`req.id`** is the sender's id for the delivery. GitHub doesn't sign it.
- **The same delivery can come twice.** Some services send again when a delivery fails, and anyone who manages the webhook can send it again by hand. Write the handler so that a second run changes nothing.
- **Answer fast.** GitHub and GitLab give up after about 10 seconds. Note in `ctx.state` what changed and let the sync do the work.
- Your code can't read the secret and never sees the signature. The secret takes at least 16 characters.
- Two secrets with `webhook` are fine: two senders, or the old and the new secret while you change one.
- Publishing asks to accept `secret:webhook_secret webhook:github`.

### Reads: questions your addon answers

*Needs Shoehorn 0.8.0.* A read is a question people and AI agents can ask your addon, such as the open issues of a project. Name it in the manifest, with a description that tells an agent when to ask it:

```json
"addon": {
  "reads": {
    "open-issues": {
      "description": "Open issues of a Jira project, oldest first",
      "params": {
        "project": { "description": "Jira project key, such as PAY", "required": true }
      }
    }
  }
}
```

`handleRead` answers. What it returns is the answer, as any JSON:

```typescript
import type { ReadRequest } from '@shoehorn-dev/addon-sdk/backend';

export function handleRead({ name, params }: ReadRequest): unknown {
  if (name === 'open-issues') return openIssues(params.project);
  return null;
}
```

Ask it with `shoehorn addon read my-addon open-issues --param project=PAY`, over MCP with `fetch`, or with `GET /api/v1/marketplace/my-addon/reads/open-issues?project=PAY`. The reference addon [`gitlab-crawler`](https://github.com/shoehorn-dev/shoehorn-addons/tree/main/gitlab-crawler) has two reads to look at.

- **A read only reads.** While `handleRead` answers, a `ctx` call that writes throws `PERMISSION_DENIED`, and so does every request but a `GET`. When the other system needs a `POST` to answer, as GraphQL APIs do, let your sync store the data in `ctx.state` and answer from there.
- **The question is checked first.** Your code only runs for a read the manifest names, with the parameters it names. Every value is text of up to 1,024 bytes. An optional parameter that wasn't given is missing from `params`.
- **Your addon answers with its own credentials** and can't tell who asks. Everyone who may use addons can ask, so don't answer with what only some people may see.
- **An answer is at most 64 KB** and is never cut: a larger one fails with `too_large`. Give the read a parameter that narrows it. It has the time a route has.
- **Keep what you published.** Scripts and agents go on asking a read the way it was. In a new version, only add reads and optional parameters. For anything else, add a read under a new name and keep the old one.
- **Write for an agent.** Short, named fields read better than the other system's whole response.
- Each read is a permission, `read:open-issues`. An admin sees it before installing, and publishing a version that adds one asks to accept it. A manifest that names reads needs a `handleRead` in the code.

### QuickJS sandbox limitations

The backend runs in a QuickJS sandbox, not Node.js. Key differences:

- **`ctx` calls are synchronous** - `ctx.http.request`, `ctx.entities.upsert` and the rest return their result directly. `async`/`await` works in your own code and in your handlers (from Shoehorn 0.8.0)
- **No `process.env`** - Use `ctx.config.get()` and `ctx.secrets.get()` instead
- **Some text is refused at publish** - Shoehorn refuses a bundle that contains `eval(`, `new Function(`, `require(`, `import(`, `process.`, `Deno.`, `Bun.`, `__proto__`, `Object.setPrototypeOf` or `globalThis.constructor` anywhere, a string or a comment included. A dependency that reads `process.env.NODE_ENV` is the usual cause: give esbuild `define: { 'process.env.NODE_ENV': '"production"' }`
- **No Node.js APIs** - No `fs`, `path`, `Buffer`, etc.
- **Some web APIs are missing** - No `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `crypto` or `structuredClone`. Build query strings with `encodeURIComponent()`
- **No `fetch()`** - Use `ctx.http.request(method, url, opts)` instead
- **Timers only run while your handler does** - `setTimeout` works if you await it. Use the `sync.schedule` cron in manifest.json for periodic work
- **Memory limit** - A run gets 64 MB. Ask for more with `limits.memoryMb` in the manifest (from Shoehorn 0.8.0). Running out throws an error your code can catch
- **Recursion is shallow** - A function that calls itself a few hundred times deep crashes the run, and `try` doesn't catch it. Walk deep data with a loop

---

## Compatibility

The SDK's version follows Shoehorn's. SDK 0.8.x describes the `ctx` and the manifest of Shoehorn 0.8. Install the SDK with the minor of the oldest Shoehorn your addon has to run on, and write that version in the manifest:

```json
"metadata": { "minShoehornVersion": "0.8.0" }
```

A Shoehorn older than that refuses to publish, install or load the addon, and says which version it needs. Leave the field out and every Shoehorn tries, and an addon that uses something newer fails when it runs. Shoehorn before 0.8.0 doesn't read the field, so it can't keep an addon off a 0.7 install.

In code, `ctx.shoehorn.version` says what the addon runs on. Check for the feature itself where you can, as in `if (ctx.state)`, and compare versions where you can't. Shoehorn before 0.8.0 has no `ctx.shoehorn`.

### What changes, and when

While the SDK is a preview:

- `ctx` and the manifest change only in minor releases (0.9, 0.10), never in a patch.
- Anything that can break a published addon is in the [upgrade notes](https://docs.shoehorn.dev/install/upgrading).
- Where the old form can keep working, it does for one more minor release, and the addon's log gets a warning.

## Installation

The SDK is on [JSR](https://jsr.io/@shoehorn-dev/addon-sdk). A project from `shoehorn addon init` is set up for it, and `npm install` is all it needs. In a project of your own:

```bash
npx jsr add --save-dev @shoehorn-dev/addon-sdk@^0.8.0
```

If npm says no version matches right after a release, check your own `min-release-age` setting: npm leaves out versions newer than it allows.

The command adds the SDK to `package.json` and JSR's registry to `.npmrc`. Then name `globals.d.ts` in `tsconfig.json`, as in [step 4](#4-create-tsconfigjson).

Until 0.8.0 is out there are only previews, and `^0.8.0` doesn't match them. Name the version to try one: `@shoehorn-dev/addon-sdk@0.8.0-preview.2`. A preview can change before 0.8.0.

Below 1.0, `^` stays within one minor, which keeps you on the SDK for Shoehorn 0.8.

If your network only lets npm reach an internal registry, that registry has to mirror `https://npm.jsr.io`. Point the `@jsr` line in `.npmrc` at it.

## Subpath Imports

The SDK has three entry points (no top-level export):

```typescript
import { ... } from '@shoehorn-dev/addon-sdk/backend'   // Backend types (QuickJS)
import { ... } from '@shoehorn-dev/addon-sdk/frontend'   // Frontend helpers (browser)
import { ... } from '@shoehorn-dev/addon-sdk/testing'     // Mock ctx for unit tests
```

The package also ships `manifest.schema.json`, the JSON Schema of `manifest.json`. Shoehorn generates it from what it reads a manifest into, and its own tests hold it to what publishing accepts.

---

## API Reference

### Backend Types

Type definitions for the `ctx` global available in addon backend code (QuickJS sandbox).

```typescript
import type { AddonContext, RouteRequest, RouteResponse, SyncResult } from '@shoehorn-dev/addon-sdk/backend';

// ctx is a global. globals.d.ts has its type
function handleSync(): SyncResult {
  const baseUrl = ctx.config.get('base_url');

  ctx.log.info('Starting sync...');

  const resp = ctx.http.request('GET', `${baseUrl}/items`, {
    secretHeaders: { Authorization: { secret: 'api_key', prefix: 'Bearer ' } },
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
| `AddonEntityInput` | An entity as `upsert` and `upsertMany` take it |
| `WritableEntityType` | The entity types an addon can write |
| `EntityLink` | Entity link shape |
| `EntityListFilter` | Filter for listing entities |
| `EntityListResult` | Result from entity list |
| `EntityBatchResult` | What `upsertMany` did with a batch |
| `EntityBatchFailure` | One entity `upsertMany` didn't write |
| `AddonDocs` | `ctx.docs` write, list and delete |
| `AddonDocInput` | A document as `upsertMany` takes it |
| `DocBatchResult` | What `ctx.docs.upsertMany` did with a batch |
| `DocBatchFailure` | One document it didn't write |
| `OwnDoc` | A document as `ctx.docs.listMine` lists it, without its text |
| `AddonSecrets` | `ctx.secrets` read operations |
| `AddonState` | `ctx.state` read, write and delete |
| `AddonMetadata` | `ctx.addon` read-only metadata |
| `RouteRequest` | Incoming route handler request |
| `RouteResponse` | Route handler response |
| `ReadRequest` | What `handleRead` gets: the read that is asked, and its parameters as text |
| `SyncResult` | Sync function result |
| `WebhookRequest` | What `handleWebhook` gets: the event name, the headers and the body as text |
| `WebhookResponse` | What `handleWebhook` answers: a status and a body |
| `EntityType` | The type of an entity an addon reads. An open set: the eight catalog types, the Kubernetes workload kinds and any other name Shoehorn has |
| `WritableEntityType` | The types an addon can write: `service`, `library`, `website`, `api`, `resource`, `component`, `system` |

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
| `sh-gap-{1,2,3,4,6,8}` | Gap utilities (4px increments) |
| `sh-grid` / `sh-grid-{2,3,4}` | Grid layouts |
| `sh-p-{0,1,2,3,4,6}` / `sh-px-{2,4}` / `sh-py-{2,4}` | Padding |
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
timeAgo(new Date(Date.now() - 7_200_000).toISOString())  // "2h ago"; a date 30 days old or more reads "2026-03-17"
```

`h()` validates tag and attribute names and escapes attribute values, but it
does not escape children. Pass user-controlled child text through `esc()` first.

### Testing

`createMockCtx` gives you a `ctx` that answers as Shoehorn does, with the same error messages. It takes your manifest, and throws without one:

```typescript
import { createMockCtx, sandboxGlobals } from '@shoehorn-dev/addon-sdk/testing';
import manifest from '../manifest.json';

const {
  ctx,
  logs, httpRequests, entityOps, stateOps,
  mockHttpResponse, mockHttpError,
} = createMockCtx({
  manifest,
  config: { base_url: 'https://api.example.com' },
  secrets: { api_key: 'test-key' },
  entities: [
    { serviceId: 'payments-api', name: 'Payments API', type: 'service', owner: 'team-payments' },
    { serviceId: 'my-addon:item-1', name: 'From an earlier sync', type: 'component' },
  ],
  state: { 'next-page': 3 },  // what ctx.state holds from earlier runs
});

// What the API answers
mockHttpResponse(
  (method, url) => method === 'GET' && url.includes('/items'),
  { status: 200, body: { items: [] }, headers: {} },
);

// Assign to globalThis, as the runtime does.
// sandboxGlobals holds Shoehorn's btoa and atob: Node's encode Latin-1, not UTF-8.
Object.assign(globalThis, { ctx }, sandboxGlobals);

// Call your addon functions, then assert:
// expect(httpRequests[0].sent.headers.authorization).toBe('Bearer test-key');
// expect(stateOps).toContainEqual({ op: 'set', key: 'next-page', value: 4 });
```

#### Ask a read

`ask()` asks your addon a [read](#reads-questions-your-addon-answers) as Shoehorn does, and gives you the answer as whoever asked gets it:

```typescript
const mock = createMockCtx({ manifest, state: { issues: [{ key: 'PAY-1' }] } });
globalThis.ctx = mock.ctx;

expect(await mock.ask(handleRead, 'open-issues', { project: 'PAY' })).toEqual([{ key: 'PAY-1' }]);
await expect(mock.ask(handleRead, 'open-issues')).rejects.toThrow('the parameter "project" is required');
```

It holds the question against the manifest, refuses writes while your handler answers, and throws when the answer is too large. Call `handleRead` yourself and none of that happens.

#### What the mock applies

The mock reads your slug and your permissions from the manifest, and refuses what Shoehorn refuses:

- A call without its scope in `permissions.shoehorn`.
- A URL or a method outside `permissions.network`, on every redirect too.
- An entity Shoehorn wouldn't store: an id that doesn't start with your slug, a type addons can't write, a tag with a comma, and the rest of the rules.
- A change to an entity that isn't yours. A seeded entity is yours when its id starts with your slug and a colon; set `own: false` on one that another writer holds.
- A document Shoehorn wouldn't store: a missing title, a `url` people can't open, a text over 256 KB, and one more than an addon can keep.
- An option `ctx.http.request` can't use, a secret or state key Shoehorn doesn't take, and a state value over 64 KB.

What it throws carries the same [code](#errors) and the same message as in Shoehorn.

It also answers as Shoehorn does. Config values come as text. Response header names are lower-cased, a JSON body is parsed, and `Set-Cookie` and `Server` are kept back. An answer over 1 MB throws `RESPONSE_TOO_LARGE`. A log line keeps the fields Shoehorn keeps. Lists come in order of name, and entities with the same name in order of their ids. A secret the manifest doesn't declare puts a warning in the log, and log fields that can't be written as JSON are left out.

What the manifest doesn't ask for, the addon doesn't get. A manifest with no `permissions.network` refuses every request, in the mock as in Shoehorn.

The mock is a Shoehorn of the version the SDK describes, which the testing entry point exports as `SHOEHORN_VERSION`. `ctx.shoehorn.version` answers it, and a manifest whose `minShoehornVersion` is newer is refused, as publishing would refuse it. Pass `shoehornVersion` to be another one, for the branches your code has per version:

```typescript
const { ctx } = createMockCtx({ manifest, shoehornVersion: '0.9.0' });
```

#### What the mock doesn't check

- The time limit, the memory limit and the rate limits. A test never waits and never runs out. The sizes and counts the mock does check are the ones in `LIMITS`.
- The network. Nothing is sent: `mockHttpResponse()` says what a request answers. A request with no answer registered throws and names the method and URL.
- Two runs at once. In Shoehorn a webhook or a route can change state or entities in the middle of a sync. In a test one call ends before the next starts.
- That every call starts over. A variable at the top of your file keeps its value from one call to the next in a test, and never does in Shoehorn.
- The sandbox. Your tests run in Node, which has `fetch`, `URL`, `TextEncoder` and the other APIs the sandbox lacks. Node runs in your time zone and the sandbox in UTC. `console.log` prints to your terminal, where Shoehorn writes it to the addon's log.
- Whether Shoehorn accepts the manifest, apart from the Shoehorn version it needs. `shoehorn addon validate` checks that without publishing, and your editor marks a wrong field when the manifest names its `$schema`.

#### How the mock is checked

Shoehorn records what its real runtime answers to a set of scenarios, with real storage behind it. The mock runs the same scenarios in this repository's tests and has to give the same answers. The scenarios are in [`conformance/`](conformance/README.md), and [`src/testing/conformance-gaps.json`](src/testing/conformance-gaps.json) lists the ones the mock can't meet.

#### Capture arrays

| Array | Holds |
|-------|-------|
| `logs` | The addon's log: `ctx.log.*()` calls and Shoehorn's own warnings |
| `httpRequests` | Every request that went out, redirects included. `sent` is the request as Shoehorn sends it: the method in upper case, header names in lower case, values as text |
| `entityOps` | All `ctx.entities.*()` calls |
| `stateOps` | All `ctx.state.*()` calls |
| `docOps` | All `ctx.docs.*()` calls |

`storedEntities()` returns the entities in the mock catalog, so a test can check what your addon wrote when its manifest doesn't have `entities:read`. `storedDocs()` returns the addon's documents with their text. Pass the ones from earlier runs as `docs`.

#### Mock matchers

| Method | Matches |
|--------|---------|
| `mockHttpResponse(matcher, response)` | Requests by method and URL. The method arrives in upper case. `response` can be a function that makes the answer from the request |
| `mockHttpError(matcher, error)` | Requests by method and URL, and throws the error |
| `mockHttpFailure(matcher, kind)` | Requests by method and URL, and makes them fail as Shoehorn reports it: an `UPSTREAM` error. `kind` is `'connection'`, `'timeout'` or `'dns'` |

#### Reset helpers

- `reset()` clears the capture arrays and keeps matchers and store data.
- `resetAll()` clears everything: captures, matchers, and the entity, document, config, secret and state stores.

---

## SDK Development

```bash
cd shoehorn-sdk
npm install
npm run check   # Type check (no emit)
npm run build   # Compile to dist/
```
