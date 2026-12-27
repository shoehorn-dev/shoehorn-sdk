// entities:read alone reads and doesn't write.
function scenario() {
  function attempt(fn) {
    try {
      return fn();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    get: attempt(function () { return ctx.entities.get("payments-api").entity.name; }),
    total: attempt(function () { return ctx.entities.list().total; }),
    upsert: attempt(function () { return ctx.entities.upsert({ serviceId: "conformance:x", name: "X", type: "service" }).status; }),
    remove: attempt(function () { return ctx.entities.delete("conformance:x"); })
  };
}
