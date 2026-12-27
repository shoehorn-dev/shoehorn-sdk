// Generated: sequence 3 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("state.delete b", function () { return typeof ctx.state.delete("b"); });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"One\", type: \"service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "One", type: "service" }); return [r.status, show(r.entity)]; });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("state.set b true", function () { return typeof ctx.state.set("b", true); });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("entities.upsert { serviceId: \"payments-api\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "payments-api", name: "One again", type: "service", tags: [" a ", "b"] }); return [r.status, show(r.entity)]; });
  step("entities.get conformance:two", function () { return show(ctx.entities.get("conformance:two").entity); });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("state.set cursor [1,2,3]", function () { return typeof ctx.state.set("cursor", [1,2,3]); });
  step("state.set a {\"nested\":{\"deep\":[{\"x\":null}]}}", function () { return typeof ctx.state.set("a", {"nested":{"deep":[{"x":null}]}}); });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One\", type: \"Service\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One", type: "Service" }); return [r.status, show(r.entity)]; });
  step("state.get a", function () { return ctx.state.get("a"); });
  step("state.get b", function () { return ctx.state.get("b"); });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
