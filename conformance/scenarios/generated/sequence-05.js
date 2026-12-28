// Generated: sequence 5 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("entities.upsert { serviceId: \"conformance:one\", name: \"A team\", type: \"team\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "A team", type: "team" }); return [r.status, show(r.entity)]; });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.upsert { serviceId: \"payments-api\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "payments-api", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("entities.get payments-api", function () { return show(ctx.entities.get("payments-api").entity); });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"Comma\", type: \"service\", tags: [\"a,b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "Comma", type: "service", tags: ["a,b"] }); return [r.status, show(r.entity)]; });
  step("state.delete b", function () { return typeof ctx.state.delete("b"); });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One", type: "service" }); return [r.status, show(r.entity)]; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One again", type: "service", tags: [" a ", "b"] }); return [r.status, show(r.entity)]; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"Comma\", type: \"service\", tags: [\"a,b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "Comma", type: "service", tags: ["a,b"] }); return [r.status, show(r.entity)]; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"Two\", type: \"library\", owner: \"team-x\", description: \"With a description\", lifecycle: \"production\", tier: \"low\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "Two", type: "library", owner: "team-x", description: "With a description", lifecycle: "production", tier: "low" }); return [r.status, show(r.entity)]; });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.upsertMany [{ serviceId: \"conformance:taken\", name: \"One\", type: \"service\" }, { serviceId: \"conformance:two\", name: \"One\", type: \"Service\" }, { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:taken", name: "One", type: "service" }, { serviceId: "conformance:two", name: "One", type: "Service" }, { serviceId: "conformance:one", name: "One again", type: "service", tags: ["a", "b"] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.upsertMany [{ serviceId: \"conformance:taken\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }, { serviceId: \"payments-api\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }, { serviceId: \"conformance:two\", name: \"One\", type: \"service\" }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:taken", name: "One again", type: "service", tags: ["a", "b"] }, { serviceId: "payments-api", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }, { serviceId: "conformance:two", name: "One", type: "service" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.get conformance:two", function () { return show(ctx.entities.get("conformance:two").entity); });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }); return [r.status, show(r.entity)]; });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One again", type: "service", tags: [" a ", "b"] }); return [r.status, show(r.entity)]; });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
