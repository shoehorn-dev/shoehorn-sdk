// The owner filter finds entities by the owners in their entity file. Without entities:own, an owner an addon wrote isn't one of those.
function scenario() {
  ctx.entities.upsert({ serviceId: "conformance:mine", name: "Mine", type: "service", lifecycle: "production", owner: "team-web" });
  function ids(filter) {
    var r = ctx.entities.list(filter);
    return { ids: r.entities.map(function (e) { return e.serviceId; }), total: r.total };
  }
  return {
    ownerTheAddonWrote: ctx.entities.get("conformance:mine").entity.owner,
    teamPayments: ids({ owner: "team-payments" }),
    teamWeb: ids({ owner: "team-web" }),
    productionOfTeamWeb: ids({ lifecycle: "production", owner: "team-web" }),
    nobody: ids({ owner: "team-nobody" })
  };
}
