// Generated: sequence 6 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"Comma\", type: \"service\", tags: [\"a,b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "Comma", type: "service", tags: ["a,b"] }); return [r.status, show(r.entity)]; });
  step("state.delete a", function () { return typeof ctx.state.delete("a"); });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("entities.get conformance:taken", function () { return show(ctx.entities.get("conformance:taken").entity); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"Comma\", type: \"service\", tags: [\"a,b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "Comma", type: "service", tags: ["a,b"] }); return [r.status, show(r.entity)]; });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("secrets.get never_declared", function () { return ctx.secrets.get("never_declared"); });
  step("entities.delete payments-api", function () { return ctx.entities.delete("payments-api").status; });
  step("entities.upsert { serviceId: \"payments-api\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "payments-api", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("entities.upsert { serviceId: \"payments-api\", name: \"\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "payments-api", name: "", type: "service" }); return [r.status, show(r.entity)]; });
  step("state.delete cursor", function () { return typeof ctx.state.delete("cursor"); });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("state.get a", function () { return ctx.state.get("a"); });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
