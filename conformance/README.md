# Addon conformance suite

These scenarios pin down what `ctx` does. Shoehorn's addon runtime and the test mock in
`@shoehorn-dev/addon-sdk/testing` both run them, and both have to give the same answers.

The answers come from the runtime. Shoehorn runs each scenario on the real runtime with its real
stores and writes down what happened. The mock passes when it gives the same.

## What's in the folder

- `defaults.json`: what every scenario starts from. An addon manifest, the installation's config
  and secrets, catalog entities that aren't the addon's, state from earlier runs, and what the API
  at `api.example.com` answers. An answer with `"fails"` instead of a status makes the request fail
  on the way: `"timeout"`, `"dns"` or `"connection"`. One with `"bodyBytes"` instead of a body has
  a body of that many bytes, every one an `x`. `shoehornVersion` is the Shoehorn both runs
  say they are, so `ctx.shoehorn.version` doesn't depend on the build that recorded it. The
  manifest, with a scenario's patch on top, has to be one that publishing accepts.
- `scenarios/<area>/<name>.js`: addon code. It defines `function scenario()`, which may be async.
  One that answers a read defines `function scenario(read)`.
- `scenarios/<area>/<name>.setup.json`: what this scenario changes in the defaults, as a JSON
  merge patch (RFC 7396). Objects merge, anything else replaces, `null` removes. `"stores": true`
  marks a scenario that reaches entities, documents, secrets or state. Most scenarios have no setup file.
  `"read"` asks the scenario as a read, with a `name` and `params`: the question is held against
  `addon.reads` in the manifest, and `scenario(read)` runs in `handleRead`, where an addon can only read.
  A catalog entity in a setup needs a description. Shoehorn seeds it as an entity file, and an
  entity file without a description gets its name as one, which the mock doesn't do.
- `scenarios/<area>/<name>.expected.json`: what the runtime gave. Recorded, never edited by hand.
- `limits.json`: every limit Shoehorn puts on an addon, and what happens at each. It isn't a
  scenario and nothing records it. See [The limits](#the-limits).
- `suite.lock`: a checksum of every other file.

## What a run gives

One JSON document:

- `result`: what `scenario()` returned. Left out when it returned nothing or threw.
- `threw`: what it threw, as `failure(e)` gives it.
- `refused`: why a read got no answer, as `CODE: message`: the question was wrong, or the answer
  too large.
- `logs`: the addon's log after the run. A line is `[level, message]`. One that kept fields is
  `[level, message, fields]`, and one whose fields couldn't be written as JSON is
  `[level, message, null]`. Shoehorn's own warnings are in it. Its
  line about a read that got no answer isn't: `refused` says that.
- `requests`: every request sent through `ctx.http`: method, URL, headers by lower-cased name and
  body.

A run passes when its document equals the expected file as JSON. Nothing is matched loosely. A
scenario that reads a timestamp, or anything else that changes between runs, reduces it itself,
for example to `typeof entity.createdAt`.

## Rules for scenario code

- It runs in the addon sandbox: no imports, no Node and no browser APIs.
- It records an error it caught with `failure(e)`, which every scenario has: the error's code, a
  colon and its message, as in `VALIDATION: entity name is required`. An error without a code
  reads `no code: ...`. The code is what addon authors compare, so no recording leaves it out.
- It can't hold text Shoehorn refuses in a bundle, such as `eval(`. Build such a string from
  two halves when a scenario needs it as data.
- Its result can't depend on the JavaScript engine. An engine's own error text, such as the
  message of a `TypeError`, differs between QuickJS and V8, so don't return it.
- Keep it to a few calls. More than 12 HTTP requests in one scenario start to wait for the rate
  limit.

## Changing the suite

The suite is recorded in Shoehorn's own repository. The copy in shoehorn-sdk isn't edited there.

1. Add or change a scenario or its setup.
2. Record it: `CONFORMANCE_UPDATE=1 ./scripts/integration/run-integration-tests.sh "./cmd/api/bootstrap/ -run TestAddonConformance"`.
3. Read the diff of the expected files. That diff is the change in what addon authors get.
4. In shoehorn-sdk, run `npm run conformance:pull` and make the mock pass.

## What the suite leaves out

The time limit, the memory limit, rate limits that make a call wait, log limits that depend on
time, and the network itself: DNS, TLS and private addresses. A mock that runs inside a test
process can't reproduce those. The SDK's README lists them.

## The limits

`limits.json` is written by hand. Each entry has:

- `id`: the name the SDK exports the value under, as `LIMITS.<id>`.
- `group`: which table of the docs page it is in. `groups` lists them in order, with their titles.
- `label`, `value` and `unit`: the row. `unit` is `seconds`, `minutes`, `MB`, `bytes`, `characters`
  or `count`.
- `manifest` and `operator`: set when the value is a default. `manifest` is the key an addon asks
  for another value with, and the range it can ask for. `operator` is the Helm setting that caps
  it, and that cap when nobody sets it.
- `whenHit`: what the addon and its caller see at the limit. `code` is the error code, when there
  is one.
- `source`: the Go package whose test holds the value to the constant that enforces it,
  `internal/addons` or `internal/marketplace` (`stated_limits_test.go` in each).

Changing a limit in the code fails that test until this file says the same. After a change here,
write the lock again by recording (step 2 above), pull the suite into shoehorn-sdk, and copy the
file to `src/data/addon-limits.json` in the docs repository. A test here compares that copy when
the docs repository is checked out next to this one.

## The lock

`suite.lock` holds `sha256:` and the SHA-256 of this, for every other file in the order of the
paths (forward slashes, sorted by byte): the path, a zero byte, the content with CRLF read as LF,
and a zero byte.
