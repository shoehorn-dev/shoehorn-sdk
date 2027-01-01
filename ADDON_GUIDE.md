# Writing a Shoehorn addon

For coding assistants, and for people, working on an addon that uses `@shoehorn-dev/addon-sdk`. The addon's own `AGENTS.md` has its commands. This file is how addons work and where they go wrong. It ships with the SDK, so it matches the version installed.

## What an addon is

A bundle of JavaScript that Shoehorn runs in a QuickJS sandbox, and a `manifest.json` that says what the bundle may do. Shoehorn calls functions the bundle puts on the global object:

- `handleRoute(request)`: a request to `/api/v1/addons/<slug>/...`. Returns `{ status, body, headers? }`.
- `handleWebhook(delivery)`: a `POST` to `/api/v1/webhooks/addons/<slug>`. `delivery` is a `WebhookRequest`: `event`, `headers` and `body`, the body as text and missing when the delivery had none. Returns a `WebhookResponse`, `{ status, body? }`, or nothing for a `204`. A service that signs its webhooks (GitHub, GitLab, Stripe, Standard Webhooks) delivers to `/signed` below that address without a key: declare a secret with `"webhook": "github"` (or `gitlab`, `stripe`, `standard`) in `addon.config`. Shoehorn checks the signature first, and the handler gets `sender` and `id` too. Never check a signature in addon code. The same delivery can come twice.
- `handleRead({ name, params })`: a question the manifest names under `addon.reads`, asked by a person or an AI agent. Returns the answer, any JSON up to `LIMITS.readAnswerBytes`.
- The sync function the manifest names in `addon.sync.function`, on the schedule in `addon.sync.schedule`. Returns a `SyncResult`.

A handler can be `async`. Each call is a fresh run of the whole bundle: nothing in memory survives from one call to the next. What has to survive goes in `ctx.state`.

The file's top-level code runs on every call, and once more when the addon is published or loaded, to find its handlers. That load has no `ctx`. Code that uses `ctx` at the top of the file is refused: use it inside the handlers. Keep the top of the file to definitions.

## Where the facts are

Read these files in the SDK's folder. They are what the installed version does.

- `src/backend/types.ts`: every `ctx` call, what it returns, what it throws.
- `src/backend/limits.ts`: every limit as `LIMITS.<name>`, with what happens when the addon reaches it.
- `src/backend/errors.ts`: the codes an error from `ctx` carries, and `isAddonError()`.
- `src/testing/mock-ctx.ts`: `createMockCtx()` and what it gives a test.
- `manifest.schema.json`: every field of the manifest. A field it doesn't have is refused when the addon is published.

## The sandbox

- It is not Node and not a browser. There is no `fetch`, `process`, `require`, `Buffer`, `URL`, `URLSearchParams`, `TextEncoder`, `crypto` or `structuredClone`, and no package that needs them works. Of `console`, only `console.log` exists.
- `ctx` calls are synchronous. `const response = ctx.http.request('GET', url)` is the response, not a promise.
- Time is the limit on computation. At the limit the code is stopped where it is, and `try` doesn't see it.
- Recursion is shallow: a function that calls itself a few hundred times deep crashes the run, and `try` doesn't catch that either. Walk deep data with a loop.

## The manifest decides what works

- `ctx.http.request` reaches only the URLs and methods in `addon.permissions.network`, over HTTPS. A redirect has to be allowed too.
- `ctx.entities` needs `entities:read` or `entities:write` in `addon.permissions.shoehorn`, `ctx.docs` needs `docs:write`, and `ctx.secrets` needs `secrets:read`.
- The `owner` you write on an entity makes a team its owner only with `entities:own` in `addon.permissions.shoehorn`, and only when it is the slug of a team that exists. Otherwise it is a label.
- A setting an admin fills in is declared in `addon.config`. `ctx.config.get(key)` reads it as text. A credential is declared there with `"type": "secret"` and the `hosts` it is for, and sent with `secretHeaders: { Authorization: { secret: key, prefix: 'Bearer ' } }` in `ctx.http.request`. Code can't read a secret that has `hosts` or `webhook`. Leave `hosts` out only when the value has to go somewhere other than a header; then read it with `ctx.secrets.get(key)`.
- When code needs a new permission, change the manifest in the same change. Publishing a version that adds permissions asks the publisher to accept them.

## Entities

- An addon writes and deletes only its own entities. Their `serviceId` starts with the addon's slug and a colon: `my-addon:item-1`.
- `upsertMany` writes up to `LIMITS.entityBatch` entities in one call. An entity it refuses comes back in `failed`, and the others are written.
- `list` returns pages: `limit` and `offset`. They come in order of name, and of id where names are the same, so a walk over the pages meets each entity once.
- `upsert` and `upsertMany` save the whole entity. A field you leave out is cleared. To change one field, start from what `get` answers.
- A field Shoehorn doesn't know throws `VALIDATION`, on an entity and on a filter. In `upsertMany` it doesn't throw: that entity comes back in `failed`.
- `listMine({ after, limit })` returns what this addon wrote, in the order of the ids. `next` is the `after` of the next page. Use it to find what is gone from the source.
- Never delete because the source answered with an empty list. A token that lost its access often gets a `200` and no items. Return `{ success: false, message }` and delete nothing. It can happen on a later page too, where it looks like the last one: Jira Cloud does this. Before you delete, make the requests that fail without access: `GET /rest/api/3/myself` for the token and `GET /rest/api/3/project/PROJ` for the project. The project alone isn't enough, because a public one answers without a valid token.

## Documents

- `ctx.docs.upsertMany` writes pages from another system, such as a wiki or runbooks, so people find them in search and agents read them. Everyone who can sign in can read them: never write a page only some people may see at its source.
- `body` is Markdown. Convert HTML in the addon, with code that needs no DOM. `url` is where people read the page, and a search result opens it.
- An `id` is the page's own id at the source, without a prefix. The whole document is saved, so a field you leave out is cleared.
- A batch holds up to `LIMITS.docBatch` documents and `LIMITS.docBatchBytes` of text, and the names in `entities`, `teams` and `tags` count as text. More than that throws, and nothing is written. One document that is wrong or too large comes back in `failed`, and the others are written.
- `listMine` returns `id`, `title`, `url` and `updatedAt`, and never the text. Compare `updatedAt` to skip a page before you fetch it, and `id` to find what is gone. Compare it with `new Date(value).toISOString()`: Shoehorn answers in UTC with milliseconds.
- Never delete because the source answered with an empty list. It is the same trap as with entities.

## Reads

- `addon.reads` names the questions the addon answers, each with a `description` and its `params`. An agent picks a read by its description: say what it returns and when to ask. A manifest with reads needs `handleRead` in the code, and the other way round nothing can ask a read the manifest doesn't name.
- While `handleRead` answers, `ctx` only reads. A call that writes throws `PERMISSION_DENIED`, and so does every request but a `GET`. For a source that needs `POST` to answer, such as GraphQL, store the data in the sync and answer from `ctx.state`.
- Every parameter is text. Shoehorn checks that the required ones are there and that no others are, and nothing more: check the value before it goes into a URL, with `encodeURIComponent`.
- The addon answers with its own credentials and can't tell who asks. Never answer with what only some people may see.
- A read and its parameters are a promise to scripts and agents that use them. In a new version, only add reads and optional parameters. For anything else, add a read under a new name and keep the old one.
- Return few, named fields, and no more rows than an agent needs. A larger answer fails, it isn't cut.
- Test a read with `mock.ask(handleRead, name, params)`, not by calling `handleRead`: only `ask` refuses what Shoehorn refuses.

## Syncs

- A sync has `LIMITS.syncSeconds`. When the source has more than fits, save how far the sync got in `ctx.state` and go on from there in the next run.
- When the other system is down or refuses the credentials, return `{ success: false, message }`. That is a failed run the admin can read, and it never counts against the addon.
- Don't let a sync throw for something that will happen again on the next run. `LIMITS.failedSyncsToSwitchOff` scheduled syncs in a row that throw, time out or crash switch the addon off. An error with the code `INTERNAL` is the exception: it is Shoehorn's failure, and it doesn't count.
- A code says whose failure it is only together with the call that threw it. `PERMISSION_DENIED` from `ctx.http` is a host your manifest doesn't allow, which an admin can fix. From `ctx.state` it is a bug in your addon. Turn an error into a message where the call is made, not in one `catch` around the whole run.
- A run that fails after it wrote something still returns `itemsSynced` and `errors` with `success: false`. The next run goes on after it, and the admin sees how far this one got.
- A `ctx` call over its rate waits for its turn. It throws `RATE_LIMITED` only when that turn would come after the run's time limit: catch it, save progress, return.
- A run can stop between any two `ctx.state` calls: the time limit, a reload, a restart. Keep what a pass needs so that half of it never reads as "nothing there". Before you delete what a finished pass kept, mark the pass done in one `set`.
- An answer over `LIMITS.httpResponseBytes` throws `RESPONSE_TOO_LARGE`, and it throws again every time you ask for the same page. Catch that code and ask for fewer results. Don't shrink the page for `UPSTREAM`: that is a request that failed on the way, and the other system may be down.
- Shoehorn can add error codes after your addon is built. Compare `e.code` with the codes you handle and rethrow the rest.
- Give `ctx.http.request` a `timeout` shorter than the time the run has left. A request that outlasts the run ends it as timed out, and that counts toward switching the addon off.

## Errors

Every error a `ctx` call throws has a `code`. Compare the code, never the message:

```ts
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

A status the other side answers with, such as 404 or 500, is not an error: `request` returns it. Check `response.status`.

## Tests

`createMockCtx({ manifest })` from `@shoehorn-dev/addon-sdk/testing` gives a `ctx` that applies the project's own manifest and answers as Shoehorn does. Assign it to `globalThis.ctx`, call the handler, and assert on what it returned and on `logs`, `httpRequests`, `entityOps`, `docOps` and `stateOps`. `storedEntities()` and `storedDocs()` return what Shoehorn would hold. `mockHttpResponse()` says what a request gets. A request nothing answers throws, so a test can't pass on a made-up response.

The mock holds a test to the sizes and counts in `LIMITS`. It doesn't reproduce time, memory, a call that waits for its turn, or a webhook that changes state in the middle of a sync. A variable at the top of the file keeps its value between calls in a test, and never does in Shoehorn.

## Never

- A credential in code, in the manifest, in a test or in a log line. Secrets are set in Shoehorn, by an admin or with `shoehorn addon secret set`.
- `eval`, `new Function`, `require(`, dynamic `import(`, `process.`, `__proto__` or `Object.setPrototypeOf` in the bundle. Publishing refuses a bundle that contains them, wherever they are, and that includes a dependency.
- A route that changes something on `GET`. Whoever may call the addon may call every route.
- Editing `dist/`. It is built from `src/`.
