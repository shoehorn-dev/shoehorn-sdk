// listMine answers 50 documents unless asked for more, and 100 at most.
function scenario() {
  for (var from = 0; from < 101; from += 100) {
    var batch = [];
    for (var i = from; i < Math.min(from + 100, 101); i++) {
      var id = ("00" + i).slice(-3);
      batch.push({ id: id, title: "N " + id, body: "text", url: "https://wiki.example.com/n/" + id });
    }
    ctx.docs.upsertMany(batch);
  }
  function page(options) {
    var r = ctx.docs.listMine(options);
    return [r.documents.length, r.next];
  }
  return {
    noLimit: page(),
    ninetyNine: page({ limit: 99 }),
    oneHundred: page({ limit: 100 }),
    oneHundredAndOne: page({ limit: 101 }),
    aMillion: page({ limit: 1000000 }),
    theRest: page({ after: "099", limit: 100 })
  };
}
