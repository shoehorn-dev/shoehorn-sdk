// Written by `npm run conformance:pull` from conformance/limits.json. Not edited by hand: a limit
// changes in Shoehorn, and the pull brings it here.

/**
 * Every limit Shoehorn puts on an addon, by name. The values are Shoehorn's own: its tests hold
 * each one to the code that enforces it, and the mock in `@shoehorn-dev/addon-sdk/testing` uses
 * them, so a test fails where production would. The comment on each says what happens at the
 * limit. https://docs.shoehorn.dev/features/addon-limits has all of them on one page.
 *
 * @example
 * ```ts
 * import { LIMITS } from '@shoehorn-dev/addon-sdk/backend';
 *
 * for (let i = 0; i < entities.length; i += LIMITS.entityBatch) {
 *   ctx.entities.upsertMany(entities.slice(i, i + LIMITS.entityBatch));
 * }
 * ```
 */
export const LIMITS = {
  // Time
  /**
   * One route or webhook call, or one answer to a question, in seconds.
   *
   * A default: `limits.routeSeconds` in the manifest asks for 1 to 30. Whoever runs Shoehorn
   * caps it with `addons.maxRouteSeconds`, 30 unless they set it.
   *
   * Shoehorn stops the code where it is. `try` and `catch` don't see it, and nothing after it
   * runs. The caller of a route and whoever asked a question get `502` with `reason:
   * "timed_out"`. A webhook's sender gets `502`.
   */
  routeSeconds: 5,
  /**
   * One API request, from arriving to the answer, in seconds.
   *
   * The API ends every request after this long, whatever the addon's own limit. A call can wait
   * for a free run slot first, and the wait counts. A run that had started is answered as timed
   * out. A call still waiting answers `503` with the code `ADDON_BUSY`: send it again.
   */
  requestSeconds: 30,
  /**
   * One sync, scheduled or started by hand, in seconds.
   *
   * The code is stopped the same way. The run is stored as failed with the reason `timed_out`.
   * `limits.routeSeconds` doesn't change this.
   */
  syncSeconds: 30,
  /**
   * One sync, its wait for a free run slot included, in seconds.
   *
   * A sync cut short by this, or one that never got a slot, is stored as failed with no reason,
   * and its error says how long it waited for room. It doesn't count toward switching the addon
   * off.
   */
  syncWithWaitSeconds: 40,
  /**
   * How long a sync started by hand keeps its caller waiting, in seconds.
   *
   * The call answers `202` with `running: true`. The sync goes on and shows up in the addon's
   * runs.
   */
  syncAnswerSeconds: 20,
  /**
   * Between the starts of two syncs of one addon, in seconds.
   *
   * A sync started by hand answers `409` with the code `SYNC_TOO_SOON`. A scheduled sync that
   * falls inside it is skipped. A sync that threw or reported a failure doesn't count once it
   * has ended, so you can fix a setting and sync again right away. A sync started by hand at
   * any other time doesn't take the next scheduled one away.
   */
  syncGapSeconds: 45,
  /**
   * Between two scheduled syncs, in minutes.
   *
   * Publishing refuses a schedule that runs more often, with `422`.
   */
  scheduleGapMinutes: 5,
  /**
   * Loading a bundle: its top-level code, in seconds.
   *
   * The new version doesn't load. Publishing answers `loaded: false` with the reason, the
   * version that ran before keeps running, and the addon's status is `error`. An addon whose
   * route limit is longer gets that long to load. Publishing runs the code twice, to check it
   * and to load it, and can take twice this long to answer.
   */
  loadSeconds: 5,
  /**
   * One ctx.http request, redirects included, in seconds.
   *
   * The call throws `UPSTREAM`. `options.timeout` sets a shorter time, in seconds. A longer one
   * is lowered to this. The run's own limit still applies, and on a route it is usually the
   * shorter one.
   */
  httpRequestSeconds: 30,
  /**
   * Connecting to the host of a ctx.http request, in seconds.
   *
   * The call throws `UPSTREAM`.
   */
  httpConnectSeconds: 10,
  /**
   * The TLS handshake of a ctx.http request, in seconds.
   *
   * The call throws `UPSTREAM`.
   */
  httpTlsSeconds: 5,
  /**
   * Waiting for the answer to a ctx.http request to start, in seconds.
   *
   * The call throws `UPSTREAM`, also when `options.timeout` allows more.
   */
  httpHeaderSeconds: 15,

  // Memory and runs at once
  /**
   * Memory for one run, in MB.
   *
   * A default: `limits.memoryMb` in the manifest asks for 32 to 512. Whoever runs Shoehorn caps
   * it with `addons.maxMemoryMb`, 128 unless they set it.
   *
   * The engine throws an `InternalError` that says `out of memory`. Code that catches it can go
   * on with what it holds. Uncaught, the run fails with the reason `threw`. When the answer to
   * a `ctx` call is what doesn't fit, the call throws `RESPONSE_TOO_LARGE`.
   */
  memoryMb: 64,
  /**
   * Memory all addon runs on one API pod reserve together, when the pod has no memory limit, in
   * MB.
   *
   * On a pod with a memory limit, which the Helm chart sets, addon runs get 45% of that limit
   * and not this number. One addon's runs can reserve half of what there is. Both are at least
   * the most one run may use (`addons.maxMemoryMb`), so that one run of that size fits: with a
   * maximum over half of what addon runs share, one addon gets more than half. Each run
   * reserves its whole memory limit before it starts, and a run without room waits for it.
   */
  memoryBudgetMb: 512,
  /**
   * Addon runs at once on one API pod.
   *
   * The next run waits for a free slot. A pod that may use more than four CPUs gets two slots
   * for each.
   */
  runsAtOnce: 8,
  /**
   * Runs of one addon at once on one API pod.
   *
   * The addon's next call waits for one of its runs to end. While it waits it holds nothing
   * another addon needs. A pod that may use more than four CPUs gets one for each.
   */
  runsAtOnceForOneAddon: 4,

  // Calls a minute
  /**
   * ctx.http requests a minute.
   *
   * A default: `limits.httpPerMinute` in the manifest asks for 1 to 3000. Whoever runs Shoehorn
   * caps it with `addons.maxHttpPerMinute`, 300 unless they set it.
   *
   * A tenth of the minute's requests can go at once. After that a request waits for its turn.
   * It throws `RATE_LIMITED` only when its turn would come after the run's time limit. A
   * request Shoehorn refuses doesn't count.
   */
  httpPerMinute: 120,
  /**
   * ctx.entities and ctx.docs calls a minute, together.
   *
   * A call waits for its turn, and throws `RATE_LIMITED` only when that would come after the
   * run's time limit. `upsertMany` counts one call for each entity or document it creates or
   * changes, and at least one.
   */
  entitiesPerMinute: 1200,
  /**
   * ctx.entities and ctx.docs calls that can go at once.
   *
   * After these the calls go at the minute's pace.
   */
  entitiesAtOnce: 200,
  /**
   * ctx.state calls a minute.
   *
   * A call waits for its turn, and throws `RATE_LIMITED` only when that would come after the
   * run's time limit.
   */
  statePerMinute: 1200,
  /**
   * ctx.state calls that can go at once.
   *
   * After these the calls go at the minute's pace.
   */
  stateAtOnce: 200,
  /**
   * ctx.secrets calls a minute.
   *
   * A call waits for its turn, and throws `RATE_LIMITED` only when that would come after the
   * run's time limit. Read a secret once in a run and keep it in a variable.
   */
  secretsPerMinute: 1200,
  /**
   * ctx.secrets calls that can go at once.
   *
   * After these the calls go at the minute's pace.
   */
  secretsAtOnce: 200,

  // Requests your addon sends
  /**
   * The body of an answer to a ctx.http request, in bytes.
   *
   * The call throws `RESPONSE_TOO_LARGE`. The body isn't cut: you get all of it or none. The
   * same request throws again every time, so ask for less. A body under this size throws the
   * same code when it doesn't fit in the run's memory once it is parsed, which a body of many
   * small objects can do.
   */
  httpResponseBytes: 1048576,
  /**
   * The body of a ctx.http request, in bytes.
   *
   * The call throws `VALIDATION` and nothing is sent.
   */
  httpRequestBytes: 5242880,
  /**
   * Requests one ctx.http call can become: the first and its redirects.
   *
   * The call throws `UPSTREAM`. Every redirect has to be allowed by `permissions.network` too,
   * or the call throws `PERMISSION_DENIED`.
   */
  httpRequestsPerCall: 5,

  // Calls to your addon
  /**
   * The body of a call to a route, in bytes.
   *
   * The caller gets `413` with the code `ADDON_413`, and the addon doesn't run.
   */
  routeBodyBytes: 1048576,
  /**
   * The body of a webhook delivery, in bytes.
   *
   * The sender gets `413` with the code `ADDON_413`, and the addon doesn't run.
   */
  webhookBodyBytes: 1048576,
  /**
   * Headers on a route's answer.
   *
   * The rest are left out, without an error. Only `retry-after`, `content-language` and names
   * that start with `x-addon-` are sent at all.
   */
  routeAnswerHeaders: 20,
  /**
   * The name of a header on a route's answer, in bytes.
   *
   * The header is left out, without an error.
   */
  routeAnswerHeaderNameBytes: 64,
  /**
   * The value of a header on a route's answer, in bytes.
   *
   * The header is left out, without an error.
   */
  routeAnswerHeaderValueBytes: 1024,

  // Questions to your addon
  /**
   * Reads in one manifest.
   *
   * The manifest is refused when you validate, upload or publish it.
   */
  reads: 20,
  /**
   * The name of a read or of a parameter, in characters.
   *
   * The manifest is refused when you validate, upload or publish it.
   */
  readNameLength: 64,
  /**
   * The description of a read or of a parameter, in characters.
   *
   * The manifest is refused when you validate, upload or publish it.
   */
  readDescriptionLength: 500,
  /**
   * Parameters of one read.
   *
   * The manifest is refused when you validate, upload or publish it.
   */
  readParams: 10,
  /**
   * The value of one parameter in a question, in bytes.
   *
   * Whoever asks gets `400` with the code `INVALID_INPUT`, and the addon doesn't run.
   */
  readParamBytes: 1024,
  /**
   * An answer, as JSON, in bytes.
   *
   * Whoever asks gets `502` with `reason: "too_large"`. The answer is never cut: return less,
   * or take a parameter that narrows the question.
   */
  readAnswerBytes: 65536,

  // Entities
  /**
   * Entities in one upsertMany.
   *
   * The whole call throws `VALIDATION` and nothing is written.
   */
  entityBatch: 100,
  /**
   * Entities list returns when you set no limit.
   *
   * Ask for the next page with `offset`.
   */
  entityListDefault: 50,
  /**
   * Entities one list call can return.
   *
   * A larger `limit` is lowered to this, without an error.
   */
  entityListMax: 100,
  /**
   * An entity's serviceId, in characters.
   *
   * `upsert` throws `VALIDATION`. In `upsertMany` that entity comes back in `failed` and the
   * others are written. The id also has to start with the addon's slug and a colon.
   */
  entityIdLength: 200,
  /**
   * An entity's name, in bytes.
   *
   * `upsert` throws `VALIDATION`. In `upsertMany` that entity comes back in `failed` and the
   * others are written.
   */
  entityNameBytes: 255,
  /**
   * An entity's description, in bytes.
   *
   * `upsert` throws `VALIDATION`. In `upsertMany` that entity comes back in `failed` and the
   * others are written.
   */
  entityDescriptionBytes: 4096,
  /**
   * An entity's tier, and its lifecycle, in characters.
   *
   * `upsert` throws `VALIDATION`. In `upsertMany` that entity comes back in `failed` and the
   * others are written.
   */
  entityLabelLength: 50,
  /**
   * An entity's owner, in characters.
   *
   * `upsert` throws `VALIDATION`. In `upsertMany` that entity comes back in `failed` and the
   * others are written.
   */
  entityOwnerLength: 255,
  /**
   * Tags on one entity.
   *
   * `upsert` throws `VALIDATION`. In `upsertMany` that entity comes back in `failed` and the
   * others are written. A tag can't be empty or hold a comma.
   */
  entityTags: 50,
  /**
   * Links on one entity.
   *
   * `upsert` throws `VALIDATION`. In `upsertMany` that entity comes back in `failed` and the
   * others are written. A link's URL starts with `http://` or `https://`.
   */
  entityLinks: 20,

  // Documents
  /**
   * Documents in one upsertMany.
   *
   * The whole call throws `VALIDATION` and nothing is written.
   */
  docBatch: 100,
  /**
   * The text of all documents in one upsertMany, in bytes.
   *
   * The whole call throws `VALIDATION` and nothing is written. The names in `entities`, `teams`
   * and `tags` count too.
   */
  docBatchBytes: 2097152,
  /**
   * Documents listMine returns when you set no limit.
   *
   * Ask for the next page with `after`.
   */
  docListDefault: 50,
  /**
   * Documents one listMine call can return.
   *
   * A larger `limit` is lowered to this, without an error.
   */
  docListMax: 100,
  /**
   * The text of one document, in bytes.
   *
   * That document comes back in `failed`, and the others are written. The text is never cut.
   */
  docBodyBytes: 262144,
  /**
   * A document's id, in characters.
   *
   * That document comes back in `failed`, and the others are written.
   */
  docIdLength: 255,
  /**
   * A document's title, in characters.
   *
   * That document comes back in `failed`, and the others are written.
   */
  docTitleLength: 255,
  /**
   * A document's url, in characters.
   *
   * That document comes back in `failed`, and the others are written.
   */
  docUrlLength: 2048,
  /**
   * A document's category, in characters.
   *
   * That document comes back in `failed`, and the others are written. A category holds letters
   * a to z, digits, dots, slashes, hyphens and underscores, and can't start with an underscore.
   */
  docCategoryLength: 64,
  /**
   * Entities a document names, its teams, and its tags.
   *
   * That document comes back in `failed`, and the others are written. Each of the three has
   * this limit of its own.
   */
  docNames: 50,
  /**
   * The name of an entity, a team or a tag on a document, in characters.
   *
   * That document comes back in `failed`, and the others are written.
   */
  docNameLength: 255,
  /**
   * Documents one installation keeps.
   *
   * A new document comes back in `failed`. Writing over one you already have still works.
   */
  docsPerInstallation: 5000,
  /**
   * The text of all documents one installation keeps, in MB.
   *
   * A document that would go over it comes back in `failed`. Delete some first. The names in
   * `entities`, `teams` and `tags` count too.
   */
  docsTextMb: 100,

  // State
  /**
   * State keys one installation keeps.
   *
   * `set` with a new key throws `VALIDATION`. Writing over a key you already have still works.
   */
  stateKeys: 100,
  /**
   * A state key, in characters.
   *
   * The call throws `VALIDATION`. A key can't be empty or hold control characters.
   */
  stateKeyLength: 128,
  /**
   * A state value, as JSON, in bytes.
   *
   * `set` throws `VALIDATION` and the old value stays.
   */
  stateValueBytes: 65536,

  // Secrets
  /**
   * A secret's key, in bytes.
   *
   * `ctx.secrets.get` throws `VALIDATION`. A key can't hold control characters, a slash, a
   * backslash or two dots in a row.
   */
  secretKeyBytes: 128,

  // Logs
  /**
   * Log lines from one run.
   *
   * The rest are dropped. One warning in the addon's log says how many. Logging never throws.
   */
  logLinesPerRun: 1000,
  /**
   * Log text from one run, in bytes.
   *
   * The rest is dropped, and one warning in the addon's log says how many lines.
   */
  logBytesPerRun: 1048576,
  /**
   * Log lines a second, over all of the addon's runs.
   *
   * Lines over the pace are dropped, with a warning that says how many.
   */
  logLinesPerSecond: 50,
  /**
   * Log lines an addon can write at once before the pace of a second applies.
   *
   * A run that logs in a tight loop reaches this before the limit for one run.
   */
  logLinesAtOnce: 500,
  /**
   * One log message, in bytes.
   *
   * The message is cut there and ends with `...[truncated]`.
   */
  logMessageBytes: 4096,
  /**
   * Fields on one log line.
   *
   * The rest are left out. Fields that can't be written as JSON, such as an object that holds
   * itself or a BigInt, are left out too. The line is logged without them.
   */
  logFields: 20,
  /**
   * The name of a log field, in bytes.
   *
   * The field is left out.
   */
  logFieldKeyBytes: 64,
  /**
   * The value of a log field, in bytes.
   *
   * The value is cut there.
   */
  logFieldValueBytes: 1024,
  /**
   * All fields of one log line together, in bytes.
   *
   * Fields past that are left out.
   */
  logFieldsBytes: 8192,
  /**
   * console output from one run, in bytes.
   *
   * The rest is dropped, with one line that says the limit was reached. Use `ctx.log` for
   * anything you want to keep. A `console` line also counts toward the run's log lines and the
   * addon's lines a second, like one written with `ctx.log`.
   */
  consoleBytesPerRun: 65536,
  /**
   * One console line, in bytes.
   *
   * The line is cut there.
   */
  consoleLineBytes: 4096,
  /**
   * Log entries Shoehorn keeps for one addon.
   *
   * The oldest goes when a new one comes. The log lives in the API pod's memory: it is empty
   * again after the addon is loaded or the API restarts.
   */
  logEntriesKept: 100,

  // Publishing
  /**
   * The backend bundle, in bytes.
   *
   * Publishing answers `413` with the code `BUNDLE_TOO_LARGE`.
   */
  bundleBytes: 2097152,
  /**
   * The whole publish request: manifest and bundle, in bytes.
   *
   * Publishing answers `413` with the code `REQUEST_TOO_LARGE`.
   */
  publishRequestBytes: 3145728,
  /**
   * A manifest sent on its own, in bytes.
   *
   * The import answers `413` with the code `REQUEST_TOO_LARGE`.
   */
  manifestImportBytes: 1048576,
  /**
   * Problems listed for a manifest that doesn't pass.
   *
   * The answer says how many there are in all.
   */
  manifestProblems: 50,
  /**
   * The shortest slug, in characters.
   *
   * Publishing answers `422`. A slug is lowercase letters, digits and hyphens. It starts with a
   * letter and doesn't end with a hyphen.
   */
  slugMinLength: 3,
  /**
   * The longest slug, in characters.
   *
   * Publishing answers `422`.
   */
  slugMaxLength: 64,

  // Syncs and their history
  /**
   * Scheduled syncs in a row that threw, timed out or crashed.
   *
   * Shoehorn switches the addon off. Its schedule stops, and its routes, webhook, reads and
   * syncs answer `409` with the code `ADDON_SWITCHED_OFF`. It stays off until you enable it,
   * reload it, save its config or publish it again. A sync started by hand, a route call, a
   * question and a sync that reports its own failure don't count. Neither does a sync that
   * failed through Shoehorn's own fault: one that let an `INTERNAL` error through, or one that
   * is stored with no reason. Any sync that ends well starts the count again.
   */
  failedSyncsToSwitchOff: 5,
  /**
   * Runs kept for one addon.
   *
   * The oldest goes when a new one is stored. Only syncs are stored as runs.
   */
  runsKept: 50,
  /**
   * Runs the runs list returns when you set no limit.
   *
   * Ask for more with `limit`, up to all that are kept.
   */
  runsListed: 20,
  /**
   * A run's stored message, and its error, in bytes.
   *
   * The text is cut there.
   */
  runTextBytes: 2048,
} as const;

/** The name of a limit in {@link LIMITS}. */
export type LimitName = keyof typeof LIMITS;
