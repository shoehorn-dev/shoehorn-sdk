// listMine answers what this addon wrote and nobody else's, in the order of the ids. next is the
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
    var r = pass ? ctx.entities.listMine(page) : ctx.entities.listMine();
    return { ids: r.entities.map(function (e) { return e.serviceId; }), next: r.next };
  }
  var before = ids(undefined, false);
  ["b", "a-c", "a1", "ab", "b:1"].forEach(function (id, i) {
    ctx.entities.upsert({ serviceId: "conformance:" + id, name: "Name " + (9 - i), type: "service", tags: ["t"] });
  });
  var walked = [];
  var after;
  do {
    var page = ctx.entities.listMine({ after: after, limit: 2 });
    page.entities.forEach(function (e) {
      walked.push(e.serviceId);
      if (e.serviceId === "conformance:a1") {
        ctx.entities.delete(e.serviceId);
      }
    });
    after = page.next;
  } while (after !== null);
  var first = ctx.entities.listMine({ limit: 1 }).entities[0];
  return {
    before: before,
    keys: Object.keys(ctx.entities.listMine()).sort(),
    sameAsGet: JSON.stringify(first) === JSON.stringify(ctx.entities.get(first.serviceId).entity),
    all: ids(undefined, false),
    emptyPage: ids({}, true),
    walked: walked,
    afterAnIdThatIsGone: ids({ after: "conformance:a1" }, true),
    afterTheLast: ids({ after: "conformance:b:1" }, true),
    exactlyOnePage: ids({ limit: 4 }, true),
    limitZero: ids({ limit: 0 }, true),
    text: attempt(function () { return ids("x", true); }),
    afterZero: attempt(function () { return ids({ after: "a\u0000" }, true); }),
    afterNumber: attempt(function () { return ids({ after: 5 }, true); }),
    limitFraction: attempt(function () { return ids({ limit: 1.5 }, true); }),
    offset: attempt(function () { return ids({ offset: 1 }, true); })
  };
}
