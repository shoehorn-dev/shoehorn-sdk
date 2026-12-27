// An addon deletes its own entities and nobody else's.
function scenario() {
  function attempt(id, pass) {
    try {
      return pass ? ctx.entities.delete(id) : ctx.entities.delete();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  ctx.entities.upsert({ serviceId: "conformance:mine", name: "Mine", type: "service" });
  return {
    mine: attempt("conformance:mine", true),
    gone: ctx.entities.get("conformance:mine"),
    again: attempt("conformance:mine", true),
    neverThere: attempt("conformance:none", true),
    someoneElses: attempt("payments-api", true),
    stillThere: ctx.entities.get("payments-api").entity.name,
    emptyId: attempt("", true),
    noId: attempt(undefined, false)
  };
}
