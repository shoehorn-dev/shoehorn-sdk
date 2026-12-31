// A call takes up to 100 documents, and it has to be a list.
function scenario() {
  function counts(batch, pass) {
    try {
      var r = pass ? ctx.docs.upsertMany(batch) : ctx.docs.upsertMany();
      return [r.created, r.updated, r.unchanged, r.failed.length];
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  function batch(n) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push({ id: "n-" + i, title: "N " + i, body: "text", url: "https://wiki.example.com/n/" + i });
    }
    return list;
  }
  // 2 MB of text in one call, in pages that are each small enough. Names count.
  function heavy(last, tags) {
    var list = batch(9);
    list.forEach(function (d, i) { d.body = new Array(i < 8 ? 256 * 1024 + 1 : last + 1).join("x"); });
    list[8].tags = tags;
    return list;
  }
  return {
    empty: counts([], true),
    oneHundred: counts(batch(100), true),
    oneHundredAgain: counts(batch(100), true),
    oneHundredAndOne: counts(batch(101), true),
    twoMegabytes: counts(heavy(0), true),
    aByteMore: counts(heavy(1), true),
    aNameMore: counts(heavy(0, ["\u00e9"]), true),
    nothing: counts(undefined, false),
    nullBatch: counts(null, true)
  };
}
