// Generated: sequence 1 of internal/addonconformance/generated_test.go in shoehorn-platform.
// Don't edit it. Change the generator and write the sequences again.
function scenario() {
  var out = [];
  // What a call gave, or what it threw, under the call's own text.
  function step(label, call) {
    try {
      var value = call();
      out.push([label, value === undefined ? "undefined" : value]);
    } catch (e) {
      out.push([label, "threw " + failure(e)]);
    }
  }
  // An entity without what changes between runs.
  function show(e) {
    return e && [e.serviceId, e.name, e.type, e.tier || null, e.lifecycle || null, e.description || null, e.owner || null, e.tags || null, e.links || null];
  }
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }); return [r.status, show(r.entity)]; });
  step("entities.upsertMany [{ serviceId: \"payments-api\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }, { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }, { serviceId: \"conformance:taken\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "payments-api", name: "One again", type: "service", tags: ["a", "b"] }, { serviceId: "conformance:one", name: "One again", type: "service", tags: [" a ", "b"] }, { serviceId: "conformance:taken", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("config.get region", function () { return ctx.config.get("region"); });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One again", type: "service", tags: [" a ", "b"] }); return [r.status, show(r.entity)]; });
  step("entities.upsertMany [{ serviceId: \"conformance:one\", name: \"One\", type: \"Service\" }, { serviceId: \"conformance:two\", name: \"One\", type: \"Service\" }, { serviceId: \"payments-api\", name: \"\", type: \"service\" }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:one", name: "One", type: "Service" }, { serviceId: "conformance:two", name: "One", type: "Service" }, { serviceId: "payments-api", name: "", type: "service" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.upsert { serviceId: \"conformance:two\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:two", name: "One again", type: "service", tags: ["a", "b"] }); return [r.status, show(r.entity)]; });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One\", type: \"Service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One", type: "Service" }); return [r.status, show(r.entity)]; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One\", type: \"Service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One", type: "Service" }); return [r.status, show(r.entity)]; });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.upsertMany [{ serviceId: \"payments-api\", name: \"Comma\", type: \"service\", tags: [\"a,b\"] }, { serviceId: \"conformance:one\", name: \"One\", type: \"service\" }, { serviceId: \"conformance:two\", name: \"One\", type: \"Service\" }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "payments-api", name: "Comma", type: "service", tags: ["a,b"] }, { serviceId: "conformance:one", name: "One", type: "service" }, { serviceId: "conformance:two", name: "One", type: "Service" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("state.set b \"text\"", function () { return typeof ctx.state.set("b", "text"); });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("entities.upsert { serviceId: \"conformance:two\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:two", name: "One again", type: "service", tags: [" a ", "b"] }); return [r.status, show(r.entity)]; });
  step("state.set cursor 1", function () { return typeof ctx.state.set("cursor", 1); });
  step("secrets.get never_declared", function () { return ctx.secrets.get("never_declared"); });
  step("entities.upsertMany [{ serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }, { serviceId: \"payments-api\", name: \"A team\", type: \"team\" }, { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:one", name: "One again", type: "service", tags: ["a", "b"] }, { serviceId: "payments-api", name: "A team", type: "team" }, { serviceId: "conformance:one", name: "One again", type: "service", tags: ["a", "b"] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.upsert { serviceId: \"conformance:two\", name: \"One\", type: \"Service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:two", name: "One", type: "Service" }); return [r.status, show(r.entity)]; });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
