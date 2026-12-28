// Generated: sequence 4 of internal/addonconformance/generated_test.go in shoehorn-platform.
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
  step("entities.get conformance:one", function () { return show(ctx.entities.get("conformance:one").entity); });
  step("secrets.get never_declared", function () { return ctx.secrets.get("never_declared"); });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("entities.list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  step("entities.get conformance:two", function () { return show(ctx.entities.get("conformance:two").entity); });
  step("entities.get conformance:taken", function () { return show(ctx.entities.get("conformance:taken").entity); });
  step("secrets.get api_token", function () { return ctx.secrets.get("api_token"); });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("state.get b", function () { return ctx.state.get("b"); });
  step("entities.upsert { serviceId: \"conformance:taken\", name: \"A team\", type: \"team\" }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:taken", name: "A team", type: "team" }); return [r.status, show(r.entity)]; });
  step("state.delete cursor", function () { return typeof ctx.state.delete("cursor"); });
  step("state.set b \"text\"", function () { return typeof ctx.state.set("b", "text"); });
  step("entities.delete conformance:one", function () { return ctx.entities.delete("conformance:one").status; });
  step("state.get cursor", function () { return ctx.state.get("cursor"); });
  step("state.set a [1,2,3]", function () { return typeof ctx.state.set("a", [1,2,3]); });
  step("entities.upsertMany [{ serviceId: \"conformance:taken\", name: \"A team\", type: \"team\" }, { serviceId: \"payments-api\", name: \"\", type: \"service\" }, { serviceId: \"conformance:two\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:taken", name: "A team", type: "team" }, { serviceId: "payments-api", name: "", type: "service" }, { serviceId: "conformance:two", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.delete conformance:two", function () { return ctx.entities.delete("conformance:two").status; });
  step("entities.upsertMany [{ serviceId: \"conformance:two\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }, { serviceId: \"conformance:taken\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }, { serviceId: \"payments-api\", name: \"One again\", type: \"service\", tags: [\"a\", \"b\"] }]", function () { var r = ctx.entities.upsertMany([{ serviceId: "conformance:two", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }, { serviceId: "conformance:taken", name: "One again", type: "service", tags: ["a", "b"] }, { serviceId: "payments-api", name: "One again", type: "service", tags: ["a", "b"] }]); return [r.created, r.updated, r.unchanged, r.failed.map(function (f) { return [f.index, f.serviceId, f.code]; })]; });
  step("entities.upsert { serviceId: \"conformance:two\", name: \"Two\", type: \"library\", owner: \"team-x\", links: [{ name: \"Docs\", url: \"https://docs.example.com/\" }] }", function () { var r = ctx.entities.upsert({ serviceId: "conformance:two", name: "Two", type: "library", owner: "team-x", links: [{ name: "Docs", url: "https://docs.example.com/" }] }); return [r.status, show(r.entity)]; });
  step("state.set a 1", function () { return typeof ctx.state.set("a", 1); });
  // What is there after all of it. A call that changed nothing where it should have, or
  // something where it shouldn't, shows here whatever the sequence did next.
  step("at the end: state", function () { return ["cursor", "a", "b"].map(function (key) { return [key, ctx.state.get(key)]; }); });
  step("at the end: entities", function () { return ["conformance:one", "conformance:two", "payments-api", "conformance:taken"].map(function (id) { return show(ctx.entities.get(id).entity); }); });
  step("at the end: the list", function () { var r = ctx.entities.list({}); return [r.total, r.entities.map(function (e) { return e.serviceId; }).sort()]; });
  return out;
}
