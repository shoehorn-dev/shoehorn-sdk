// Generated: sequence 7 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("config.get region", function () { return ctx.config.get("region"); });
  step("entities.get conformance:taken", function () { return show(ctx.entities.get("conformance:taken").entity); });
  step("state.set b null", function () { return typeof ctx.state.set("b", null); });
  step("state.delete cursor", function () { return typeof ctx.state.delete("cursor"); });
  step("config.get max_results", function () { return ctx.config.get("max_results"); });
  step("entities.upsert { serviceId: \"payments-api\", name: \"A team\", type: \"team\" }", function () { var r = ctx.entities.upsert({ serviceId: "payments-api", name: "A team", type: "team" }); return [r.status, show(r.entity)]; });
  step("config.get max_results", function () { return ctx.config.get("max_results"); });
  step("entities.upsertMany [{ serviceId: \"conformance:two\", name: \"Comma\", type: \"service\", tags: [\"a,b\"] }, { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }, { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:two", name: "Comma", type: "service", tags: ["a,b"] }, { serviceId: "conformance:one", name: "One again", type: "service", tags: ["a", "b"] }, { serviceId: "conformance:one", name: "One again", type: "service", tags: ["a", "b"] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One", type: "service" }); return [r.status, show(r.entity)]; });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("state.delete b", function () { return typeof ctx.state.delete("b"); });
  step("entities.delete conformance:one", function () { return ctx.entities.delete("conformance:one").status; });
  step("entities.delete conformance:taken", function () { return ctx.entities.delete("conformance:taken").status; });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("config.get max_results", function () { return ctx.config.get("max_results"); });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
