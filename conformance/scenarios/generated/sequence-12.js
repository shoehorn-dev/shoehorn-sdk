// Generated: sequence 12 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("state.set a 1", function () { return typeof ctx.state.set("a", 1); });
  step("state.get a", function () { return ctx.state.get("a"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"One\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "One", type: "service" }); return [r.status, show(r.entity)]; });
  step("config.get region", function () { return ctx.config.get("region"); });
  step("entities.upsert { serviceId: \"conformance:two\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:two", name: "One again", type: "service", tags: ["a", "b"] }); return [r.status, show(r.entity)]; });
  step("entities.get conformance:two", function () { return show(ctx.entities.get("conformance:two").entity); });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("state.get a", function () { return ctx.state.get("a"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"A team\", type: \"team\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "A team", type: "team" }); return [r.status, show(r.entity)]; });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("state.set b \"text\"", function () { return typeof ctx.state.set("b", "text"); });
  step("entities.upsertMany [{ serviceId: \"conformance:one\", name: \"A team\", type: \"team\" }, { serviceId: \"conformance:two\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }, { serviceId: \"conformance:two\", name: \"One\", type: \"Service\" }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:one", name: "A team", type: "team" }, { serviceId: "conformance:two", name: "One again", type: "service", tags: [" a ", "b"] }, { serviceId: "conformance:two", name: "One", type: "Service" }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("secrets.get never_declared", function () { return ctx.secrets.get("never_declared"); });
  step("entities.delete payments-api", function () { return ctx.entities.delete("payments-api").status; });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
