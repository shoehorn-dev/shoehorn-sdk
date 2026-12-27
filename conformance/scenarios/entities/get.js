// get answers any entity in the catalog, and null for one that isn't there.
function scenario() {
  function strip(entity) {
    if (entity) {
      delete entity.createdAt;
      delete entity.updatedAt;
    }
    return entity;
  }
  function attempt(id, pass) {
    try {
      return pass ? ctx.entities.get(id) : ctx.entities.get();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  ctx.entities.upsert({ serviceId: "conformance:mine", name: "Mine", type: "service" });
  return {
    someoneElses: strip(ctx.entities.get("payments-api").entity),
    withFewFields: strip(ctx.entities.get("billing-lib").entity),
    mine: strip(ctx.entities.get("conformance:mine").entity),
    missing: ctx.entities.get("conformance:none"),
    emptyId: attempt("", true),
    noId: attempt(undefined, false)
  };
}
