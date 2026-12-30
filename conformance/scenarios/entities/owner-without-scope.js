// Without entities:own, an owner is a label, also when it is the slug of a team.
function scenario() {
  var status = ctx.entities.upsert({ serviceId: "conformance:a", name: "Owner a", type: "service", owner: "team-web" }).status;
  return {
    status: status,
    label: ctx.entities.get("conformance:a").entity.owner,
    owned: ctx.entities.list({ owner: "team-web" }).entities.map(function (e) { return e.serviceId; })
  };
}
