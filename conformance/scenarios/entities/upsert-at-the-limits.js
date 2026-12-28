// The longest and the most Shoehorn takes in one entity.
function scenario() {
  function many(n, make) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push(make(i));
    }
    return list;
  }
  var result = ctx.entities.upsert({
    serviceId: "conformance:" + "a".repeat(188),
    name: "n".repeat(255),
    type: "system",
    tier: "t".repeat(50),
    lifecycle: "l".repeat(50),
    description: "d".repeat(4096),
    owner: "o".repeat(255),
    tags: many(50, function (i) { return "tag-" + i; }),
    links: many(20, function (i) { return { name: "Link " + i, url: "https://example.com/" + i }; })
  });
  var entity = result.entity;
  return {
    status: result.status,
    id: entity.serviceId.length,
    name: entity.name.length,
    tier: entity.tier.length,
    lifecycle: entity.lifecycle.length,
    description: entity.description.length,
    owner: entity.owner.length,
    tags: entity.tags.length,
    links: entity.links.length
  };
}
