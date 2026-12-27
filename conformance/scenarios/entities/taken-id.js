// An id that belongs to another writer can't be written or deleted, even when it starts with the addon's slug.
function scenario() {
  function attempt(fn) {
    try {
      return fn();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  var taken = { serviceId: "conformance:taken", name: "Mine now", type: "service" };
  return {
    upsert: attempt(function () { return ctx.entities.upsert(taken).status; }),
    upsertMany: attempt(function () { return ctx.entities.upsertMany([taken, { serviceId: "conformance:free", name: "Free", type: "service" }]); }),
    remove: attempt(function () { return ctx.entities.delete("conformance:taken"); }),
    nameAfter: ctx.entities.get("conformance:taken").entity.name
  };
}
