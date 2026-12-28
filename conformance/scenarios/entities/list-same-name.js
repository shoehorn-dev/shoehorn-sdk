// Entities with the same name come in the order of their ids, so a walk over the pages meets each
// of them once.
function scenario() {
  ["c", "a", "d", "b"].forEach(function (id) {
    ctx.entities.upsert({ serviceId: "conformance:same-" + id, name: "Same name", type: "component" });
  });
  function page(offset) {
    return ctx.entities.list({ type: "component", limit: 2, offset: offset }).entities.map(function (e) { return e.serviceId; });
  }
  return { first: page(0), second: page(2), third: page(4) };
}
