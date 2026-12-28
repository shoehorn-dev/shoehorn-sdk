// Generated: sequence 11 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("state.get b", function () { return ctx.state.get("b"); });
  step("secrets.get webhook_secret", function () { return ctx.secrets.get("webhook_secret"); });
  step("config.get max_results", function () { return ctx.config.get("max_results"); });
  step("entities.get conformance:taken", function () { return show(ctx.entities.get("conformance:taken").entity); });
  step("state.delete cursor", function () { return typeof ctx.state.delete("cursor"); });
  step("entities.get conformance:two", function () { return show(ctx.entities.get("conformance:two").entity); });
  step("entities.upsert { serviceId: \"conformance:two\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:two", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }); return [r.status, show(r.entity)]; });
  step("entities.get conformance:two", function () { return show(ctx.entities.get("conformance:two").entity); });
  step("secrets.get webhook_secret", function () { return ctx.secrets.get("webhook_secret"); });
  step("state.set a null", function () { return typeof ctx.state.set("a", null); });
  step("config.get region", function () { return ctx.config.get("region"); });
  step("entities.upsert { serviceId: \"conformance:two\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:two", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("entities.upsertMany [{ serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }, { serviceId: \"conformance:two\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }, { serviceId: \"conformance:taken\", name: \"Two\", type: \"library\", owner: \"team-x\", description: \"With a description\", lifecycle: \"production\", tier: \"low\" }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:one", name: "One again", type: "service", tags: [" a ", "b"] }, { serviceId: "conformance:two", name: "One again", type: "service", tags: [" a ", "b"] }, { serviceId: "conformance:taken", name: "Two", type: "library", owner: "team-x", description: "With a description", lifecycle: "production", tier: "low" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.delete conformance:taken", function () { return ctx.entities.delete("conformance:taken").status; });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("state.set cursor {\"nested\":{\"deep\":[{\"x\":null}]}}", function () { return typeof ctx.state.set("cursor", {"nested":{"deep":[{"x":null}]}}); });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("state.delete a", function () { return typeof ctx.state.delete("a"); });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.upsertMany [{ serviceId: \"conformance:one\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }, { serviceId: \"conformance:two\", name: \"One\", type: \"service\" }, { serviceId: \"payments-api\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:one", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }, { serviceId: "conformance:two", name: "One", type: "service" }, { serviceId: "payments-api", name: "One again", type: "service", tags: [" a ", "b"] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
