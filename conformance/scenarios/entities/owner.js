// With entities:own, an owner that is the slug of a team owns the entity. Any other owner is a label.
function scenario() {
  function ids(owner) {
    var r = ctx.entities.list({ owner: owner });
    return { ids: r.entities.map(function (e) { return e.serviceId; }), total: r.total };
  }
  function entity(id, owner) {
    return { serviceId: "conformance:" + id, name: "Owner " + id, type: "service", owner: owner };
  }
  var batch = ctx.entities.upsertMany([entity("a", "team-web"), entity("b", "team-nobody"), entity("c", "Team-Web")]);
  var single = ctx.entities.upsert(entity("d", "team-web")).status;
  var written = { web: ids("team-web"), nobody: ids("team-nobody"), otherCase: ids("Team-Web") };
  var again = ctx.entities.upsert(entity("d", "team-web")).status;
  var moved = ctx.entities.upsert(entity("d", "team-nobody")).status;
  return {
    batch: batch, single: single, written: written, again: again, moved: moved,
    label: ctx.entities.get("conformance:d").entity.owner,
    afterTheMove: ids("team-web")
  };
}
