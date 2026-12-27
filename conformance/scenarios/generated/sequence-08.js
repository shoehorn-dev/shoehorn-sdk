// Generated: sequence 8 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("state.delete cursor", function () { return typeof ctx.state.delete("cursor"); });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }); return [r.status, show(r.entity)]; });
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("entities.upsertMany [{ serviceId: \"conformance:one\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }, { serviceId: \"conformance:taken\", name: \"\", type: \"service\" }, { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\" a \", \"b\"] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:one", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }, { serviceId: "conformance:taken", name: "", type: "service" }, { serviceId: "conformance:one", name: "One again", type: "service", tags: [" a ", "b"] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("state.delete cursor", function () { return typeof ctx.state.delete("cursor"); });
  step("state.set b 1", function () { return typeof ctx.state.set("b", 1); });
  step("state.delete b", function () { return typeof ctx.state.delete("b"); });
  step("entities.delete conformance:one", function () { return ctx.entities.delete("conformance:one").status; });
  step("state.set b null", function () { return typeof ctx.state.set("b", null); });
  step("entities.get conformance:taken", function () { return show(ctx.entities.get("conformance:taken").entity); });
  step("state.set b \"text\"", function () { return typeof ctx.state.set("b", "text"); });
  step("entities.upsert { serviceId: \"conformance:one\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:one", name: "One again", type: "service", tags: ["a", "b"] }); return [r.status, show(r.entity)]; });
  step("state.set a {\"nested\":{\"deep\":[{\"x\":null}]}}", function () { return typeof ctx.state.set("a", {"nested":{"deep":[{"x":null}]}}); });
  step("entities.delete conformance:one", function () { return ctx.entities.delete("conformance:one").status; });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
