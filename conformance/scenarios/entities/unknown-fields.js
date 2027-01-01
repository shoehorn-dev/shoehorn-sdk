// A field Shoehorn doesn't know is refused, in a filter, an entity and a link, and nothing is
// written. What get() gave can be written back as it is.
function scenario() {
  function attempt(call) {
    try {
      return call();
    } catch (e) {
      return failure(e);
    }
  }
  function entityWith(name, value) {
    var entity = { serviceId: "conformance:x", name: "X", type: "service" };
    entity[name] = value;
    return entity;
  }
  function list(filter) {
    return attempt(function () {
      return ctx.entities.list(filter).total > 0;
    });
  }
  function upsert(entity) {
    return attempt(function () {
      return ctx.entities.upsert(entity).status;
    });
  }
  return {
    filterTypo: list({ lifecyle: "production" }),
    filterCase: list({ Type: "service" }),
    filterNull: list({ mine: null }),
    filterUndefined: list({ mine: undefined }),
    filterFirstByName: list({ zeta: 1, alpha: 1 }),
    filterTypeBeforeUnknown: list({ nope: 1, type: 5 }),
    entityTypo: upsert(entityWith("descripton", "text")),
    linkTypo: upsert(entityWith("links", [{ name: "Docs", href: "https://example.com" }])),
    nothingWritten: ctx.entities.get("conformance:x").entity,
    batch: ctx.entities.upsertMany([
      entityWith("owners", ["a"]),
      { serviceId: "conformance:good", name: "Good", type: "service" }
    ]),
    writtenBack: upsert(ctx.entities.get("conformance:good").entity)
  };
}
