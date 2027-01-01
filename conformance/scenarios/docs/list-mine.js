// listMine answers what this addon wrote, in the order of the ids, without the text. next is the
// after of the next page, and null on the last one.
function scenario() {
  function attempt(call) {
    try {
      return call();
    } catch (e) {
      return failure(e);
    }
  }
  function ids(page, pass) {
    var r = pass ? ctx.docs.listMine(page) : ctx.docs.listMine();
    return { ids: r.documents.map(function (d) { return d.id; }), next: r.next };
  }
  var before = ids(undefined, false);
  ctx.docs.upsertMany(["b", "a-c", "a1", "ab", "B:1", "\u00e9"].map(function (id, i) {
    return {
      id: id,
      title: " Title " + (9 - i),
      body: "text",
      url: "https://wiki.example.com/" + i,
      updatedAt: i % 2 ? undefined : "2026-12-30T12:00:0" + i + "+02:00"
    };
  }));
  var walked = [];
  var after;
  do {
    var page = ctx.docs.listMine({ after: after, limit: 2 });
    page.documents.forEach(function (d) {
      walked.push(d.id);
      if (d.id === "a1") {
        ctx.docs.delete(d.id);
      }
    });
    after = page.next;
  } while (after !== null);
  return {
    before: before,
    keys: Object.keys(ctx.docs.listMine()).sort(),
    whole: ctx.docs.listMine().documents,
    emptyPage: ids({}, true),
    walked: walked,
    afterAnIdThatIsGone: ids({ after: "a1" }, true),
    afterTheLast: ids({ after: "\u00e9" }, true),
    exactlyOnePage: ids({ limit: 5 }, true),
    limitZero: ids({ limit: 0 }, true),
    text: attempt(function () { return ids("x", true); }),
    afterZero: attempt(function () { return ids({ after: "a\u0000" }, true); }),
    afterNumber: attempt(function () { return ids({ after: 5 }, true); }),
    limitFraction: attempt(function () { return ids({ limit: 1.5 }, true); }),
    offset: attempt(function () { return ids({ offset: 1 }, true); })
  };
}
