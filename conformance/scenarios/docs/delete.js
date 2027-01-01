// delete takes the id the document was written with. A document that is written again after it is new.
function scenario() {
  function remove(id) {
    try {
      return ctx.docs.delete(id);
    } catch (e) {
      return failure(e);
    }
  }
  function write() {
    var r = ctx.docs.upsertMany([{ id: "1", title: "T", body: "text", url: "https://wiki.example.com/1" }]);
    return [r.created, r.updated, r.unchanged];
  }
  return {
    neverThere: remove("1"),
    written: write(),
    otherCase: remove(" 1"),
    deleted: remove("1"),
    twice: remove("1"),
    writtenAgain: write(),
    there: ctx.docs.listMine().documents.length,
    empty: remove(""),
    nothing: remove(),
    withAZero: remove("a\u0000b"),
    longerThanAnIdCanBe: remove(new Array(301).join("a")).length
  };
}
