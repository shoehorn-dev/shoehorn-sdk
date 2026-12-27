// A wrong type in an argument is refused with a message that names the argument, before anything
// is read or written.
function scenario() {
  function attempt(call) {
    try {
      call();
      return "no throw";
    } catch (e) {
      return failure(e);
    }
  }
  function entityWith(name, value) {
    var entity = { serviceId: "conformance:x", name: "X", type: "service" };
    entity[name] = value;
    return entity;
  }
  function get(id) {
    return attempt(function () {
      ctx.entities.get(id);
    });
  }
  function remove(id) {
    return attempt(function () {
      ctx.entities.delete(id);
    });
  }
  function list(filter) {
    return attempt(function () {
      ctx.entities.list(filter);
    });
  }
  function upsert(entity) {
    return attempt(function () {
      ctx.entities.upsert(entity);
    });
  }
  function upsertMany(entities) {
    return attempt(function () {
      ctx.entities.upsertMany(entities);
    });
  }
  var circular = entityWith("name", "X");
  circular.self = circular;
  return {
    getNumber: get(5),
    getObject: get({}),
    getArray: get(["a"]),
    getBoolean: get(true),
    deleteNumber: remove(5),
    listText: list("x"),
    listNumber: list(5),
    listArray: list([]),
    listLimitFraction: list({ limit: 1.5 }),
    listLimitText: list({ limit: "10" }),
    listLimitTooLargeToCount: list({ limit: 1e30 }),
    listOffsetBoolean: list({ offset: true }),
    listTypeNumber: list({ type: 5 }),
    listOwnerObject: list({ owner: {} }),
    upsertText: upsert("text"),
    upsertNumber: upsert(5),
    upsertArray: upsert([entityWith("name", "X")]),
    idNumber: upsert(entityWith("serviceId", 5)),
    nameNumber: upsert(entityWith("name", 5)),
    typeObject: upsert(entityWith("type", {})),
    descriptionBoolean: upsert(entityWith("description", true)),
    tagsText: upsert(entityWith("tags", "a")),
    tagsWithANumber: upsert(entityWith("tags", ["a", 1])),
    linksText: upsert(entityWith("links", "x")),
    linksWithText: upsert(entityWith("links", ["x"])),
    linkUrlNumber: upsert(entityWith("links", [{ name: "n", url: 5 }])),
    linkNameObject: upsert(entityWith("links", [{ name: {}, url: "https://example.com" }])),
    valueJsonCannotHold: upsert(circular),
    upsertManyText: upsertMany("x"),
    upsertManyObject: upsertMany({}),
    // Nothing in this batch can be written, so each entity comes back with why.
    refusedInABatch: ctx.entities.upsertMany(["text", entityWith("name", 5), entityWith("tags", [1])]).failed
  };
}
