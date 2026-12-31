// Generated: sequence 3 of internal/addonconformance/generated_docs_test.go in shoehorn-platform.
// Don't edit it. Change the generator and write the sequences again.
function scenario() {
  var out = [];
  function step(label, call) {
    try {
      out.push([label, call()]);
    } catch (e) {
      out.push([label, "threw " + failure(e)]);
    }
  }
  function ids(page) {
    return [page.documents.map(function (d) { return d.id; }), page.next];
  }
  step("delete two", function () { return ctx.docs.delete("two").status; });
  step("delete Two", function () { return ctx.docs.delete("Two").status; });
  step("delete three", function () { return ctx.docs.delete("three").status; });
  step("upsertMany [{ id: \"Two\", title: \"Two\", body: \"text, changed\", entities: [\"payments-api\"], url: \"https://wiki.example.com/Two\" }, { id: \"one\", title: \"Two\", body: \"text\", updatedAt: \"2026-12-30T10:00:00Z\", category: \"runbook\", url: \"https://wiki.example.com/one\" }]", function () { var r = ctx.docs.upsertMany([{ id: "Two", title: "Two", body: "text, changed", entities: ["payments-api"], url: "https://wiki.example.com/Two" }, { id: "one", title: "Two", body: "text", updatedAt: "2026-12-30T10:00:00Z", category: "runbook", url: "https://wiki.example.com/one" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.id, f.code]; })]; });
  step("upsertMany [{ id: \"two\", title: \"Two\", body: \"text, changed\", entities: [\"payments-api\"], url: \"https://wiki.example.com/two\" }, { id: \"one\", title: \"Two\", body: \"text\", updatedAt: \"2026-12-30T10:00:00Z\", category: \"runbook\", url: \"https://wiki.example.com/one\" }]", function () { var r = ctx.docs.upsertMany([{ id: "two", title: "Two", body: "text, changed", entities: ["payments-api"], url: "https://wiki.example.com/two" }, { id: "one", title: "Two", body: "text", updatedAt: "2026-12-30T10:00:00Z", category: "runbook", url: "https://wiki.example.com/one" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.id, f.code]; })]; });
  step("listMine", function () { return ids(ctx.docs.listMine()); });
  step("delete two", function () { return ctx.docs.delete("two").status; });
  step("upsertMany [{ id: \"two\", title: \"Two\", body: \"text\", updatedAt: \"2026-12-30T10:00:00Z\", category: \"runbook\", url: \"https://wiki.example.com/two\" }, { id: \"Two\", title: \"Comma\", body: \"text\", tags: [\"\"], url: \"https://wiki.example.com/Two\" }, { id: \"two\", title: \"Two\", body: \"text\", updatedAt: \"2026-12-30T10:00:00Z\", category: \"runbook\", url: \"https://wiki.example.com/two\" }]", function () { var r = ctx.docs.upsertMany([{ id: "two", title: "Two", body: "text", updatedAt: "2026-12-30T10:00:00Z", category: "runbook", url: "https://wiki.example.com/two" }, { id: "Two", title: "Comma", body: "text", tags: [""], url: "https://wiki.example.com/Two" }, { id: "two", title: "Two", body: "text", updatedAt: "2026-12-30T10:00:00Z", category: "runbook", url: "https://wiki.example.com/two" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.id, f.code]; })]; });
  step("delete two", function () { return ctx.docs.delete("two").status; });
  step("upsertMany [{ id: \"three\", title: \"Two\", body: \"text\", updatedAt: \"2026-12-30T10:00:00Z\", category: \"runbook\", url: \"https://wiki.example.com/three\" }, { id: \"two\", title: \" One \", body: \"# One\", tags: [\"a\", \" a\"], url: \"https://wiki.example.com/two\" }]", function () { var r = ctx.docs.upsertMany([{ id: "three", title: "Two", body: "text", updatedAt: "2026-12-30T10:00:00Z", category: "runbook", url: "https://wiki.example.com/three" }, { id: "two", title: " One ", body: "# One", tags: ["a", " a"], url: "https://wiki.example.com/two" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.id, f.code]; })]; });
  step("listMine", function () { return ids(ctx.docs.listMine()); });
  step("listMine", function () { return ids(ctx.docs.listMine()); });
  step("listMine after Two", function () { return ids(ctx.docs.listMine({ after: "Two", limit: 1 })); });
  step("upsertMany [{ id: \"three\", title: \"Comma\", body: \"text\", tags: [\"\"], url: \"https://wiki.example.com/three\" }, { id: \"two\", title: \" One \", body: \"# One\", tags: [\"a\", \" a\"], url: \"https://wiki.example.com/two\" }]", function () { var r = ctx.docs.upsertMany([{ id: "three", title: "Comma", body: "text", tags: [""], url: "https://wiki.example.com/three" }, { id: "two", title: " One ", body: "# One", tags: ["a", " a"], url: "https://wiki.example.com/two" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.id, f.code]; })]; });
  step("delete one", function () { return ctx.docs.delete("one").status; });
  step("upsertMany [{ id: \"Two\", title: \"Two\", body: \"text, changed\", entities: [\"payments-api\"], url: \"https://wiki.example.com/Two\" }, { id: \"one\", title: \"Comma\", body: \"text\", tags: [\"\"], url: \"https://wiki.example.com/one\" }]", function () { var r = ctx.docs.upsertMany([{ id: "Two", title: "Two", body: "text, changed", entities: ["payments-api"], url: "https://wiki.example.com/Two" }, { id: "one", title: "Comma", body: "text", tags: [""], url: "https://wiki.example.com/one" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.id, f.code]; })]; });
  step("at the end", function () { return ctx.docs.listMine().documents; });
  return out;
}
