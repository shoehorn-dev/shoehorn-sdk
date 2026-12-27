// list answers every entity in the catalog, the addon's and everyone else's.
function scenario() {
  ctx.entities.upsert({ serviceId: "conformance:mine", name: "Mine", type: "service", lifecycle: "production", owner: "team-web" });
  ctx.entities.upsert({ serviceId: "conformance:aaa", name: "Zebra", type: "library" });
  function ids(filter, pass) {
    var r = pass ? ctx.entities.list(filter) : ctx.entities.list();
    return { ids: r.entities.map(function (e) { return e.serviceId; }), total: r.total };
  }
  return {
    keys: Object.keys(ctx.entities.list()).sort(),
    all: ids(undefined, false),
    emptyFilter: ids({}, true),
    services: ids({ type: "service" }, true),
    production: ids({ lifecycle: "production" }, true),
    productionServices: ids({ type: "service", lifecycle: "production" }, true),
    noMatch: ids({ type: "api" }, true),
    typeInCapitals: ids({ type: "Service" }, true),
    filtersShoehornDoesNotKnow: ids({ search: "Payments", name: "Mine" }, true)
  };
}
