// Every field an addon can write, and what comes back.
function scenario() {
  function strip(entity) {
    delete entity.createdAt;
    delete entity.updatedAt;
    return entity;
  }
  var full = ctx.entities.upsert({
    serviceId: "conformance:full",
    name: "Full",
    type: "api",
    tier: "high",
    lifecycle: "production",
    description: "Everything set",
    owner: "team-payments",
    tags: [" billing ", "eu"],
    links: [{ name: "Docs", url: "https://docs.example.com/full", icon: "book" }, { name: "Board", url: "http://board.example.com" }]
  });
  var bare = ctx.entities.upsert({ serviceId: "conformance:full", name: "Full", type: "api" });
  var odd = ctx.entities.upsert({ serviceId: "conformance:odd", name: "Odd", type: "Library", extra: "ignored", tags: [], links: [], owner: "" });
  return { full: strip(full.entity), cleared: [bare.status, strip(bare.entity)], odd: strip(odd.entity) };
}
