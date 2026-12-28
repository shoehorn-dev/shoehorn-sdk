// Generated: sequence 10 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("config.get max_results", function () { return ctx.config.get("max_results"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "One again", type: "service", tags: ["a", "b"] }); return [r.status, show(r.entity)]; });
  step("state.delete a", function () { return typeof ctx.state.delete("a"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"One\", type: \"Service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "One", type: "Service" }); return [r.status, show(r.entity)]; });
  step("config.get missing", function () { return ctx.config.get("missing"); });
  step("secrets.get never_declared", function () { return ctx.secrets.get("never_declared"); });
  step("state.delete cursor", function () { return typeof ctx.state.delete("cursor"); });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("entities.delete conformance:taken", function () { return ctx.entities.delete("conformance:taken").status; });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("config.get missing", function () { return ctx.config.get("missing"); });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("entities.get payments-api", function () { return show(ctx.entities.get("payments-api").entity); });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"A team\", type: \"team\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "A team", type: "team" }); return [r.status, show(r.entity)]; });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"One\", type: \"Service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "One", type: "Service" }); return [r.status, show(r.entity)]; });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
