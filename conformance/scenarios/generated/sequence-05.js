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
  step("entities.upsertMany [{ serviceId: \"conformance:one\", name: \"A team\", type: \"team\" }, { serviceId: \"conformance:one\", name: \"\", type: \"service\" }, { serviceId: \"payments-api\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:one", name: "A team", type: "team" }, { serviceId: "conformance:one", name: "", type: "service" }, { serviceId: "payments-api", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"Two\", type: \"library\", owner: \"team-x\", description: \"With a description\", lifecycle: \"production\", tier: \"low\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "Two", type: "library", owner: "team-x", description: "With a description", lifecycle: "production", tier: "low" }); return [r.status, show(r.entity)]; });
  step("config.get region", function () { return ctx.config.get("region"); });
  step("entities.delete payments-api", function () { return ctx.entities.delete("payments-api").status; });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("entities.get payments-api", function () { return show(ctx.entities.get("payments-api").entity); });
  step("state.get a", function () { return ctx.state.get("a"); });
  step("entities.get conformance:taken", function () { return show(ctx.entities.get("conformance:taken").entity); });
  step("entities.delete conformance:one", function () { return ctx.entities.delete("conformance:one").status; });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("entities.upsertMany [{ serviceId: \"conformance:two\", name: \"One\", type: \"Service\" }, { serviceId: \"payments-api\", name: \"Comma\", type: \"service\", tags: [\"a,b\"] }, { serviceId: \"conformance:two\", name: \"\", type: \"service\" }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:two", name: "One", type: "Service" }, { serviceId: "payments-api", name: "Comma", type: "service", tags: ["a,b"] }, { serviceId: "conformance:two", name: "", type: "service" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.delete conformance:one", function () { return ctx.entities.delete("conformance:one").status; });
  step("entities.get conformance:two", function () { return show(ctx.entities.get("conformance:two").entity); });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("state.set a null", function () { return typeof ctx.state.set("a", null); });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
