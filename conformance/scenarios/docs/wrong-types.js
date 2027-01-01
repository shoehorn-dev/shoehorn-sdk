// A wrong type in an argument is refused with a message that names the argument. In upsertMany a
// document with one comes back with why, and nothing in this file is written.
function scenario() {
  function attempt(call) {
    try {
      call();
      return "no throw";
    } catch (e) {
      return failure(e);
    }
  }
  function docWith(name, value) {
    var doc = { id: "1", title: "T", body: "text", url: "https://wiki.example.com/1" };
    doc[name] = value;
    return doc;
  }
  function upsertMany(docs) {
    return attempt(function () { ctx.docs.upsertMany(docs); });
  }
  var circular = docWith("title", "T");
  circular.self = circular;
  return {
    batchText: upsertMany("x"),
    batchObject: upsertMany({}),
    batchNumber: upsertMany(5),
    batchCircular: upsertMany([circular]),
    deleteNumber: attempt(function () { ctx.docs.delete(5); }),
    deleteObject: attempt(function () { ctx.docs.delete({}); }),
    refused: ctx.docs.upsertMany([
      "text",
      null,
      ["a"],
      docWith("id", 5),
      docWith("title", 5),
      docWith("body", {}),
      docWith("url", true),
      docWith("updatedAt", 1767088800000),
      docWith("category", ["runbook"]),
      docWith("entities", "payments-api"),
      docWith("teams", {}),
      docWith("tags", ["a", 1])
    ])
  };
}
