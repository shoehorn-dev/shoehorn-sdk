// A batch takes up to 100 entities, and it has to be a list.
function scenario() {
  function counts(batch, pass) {
    try {
      var r = pass ? ctx.entities.upsertMany(batch) : ctx.entities.upsertMany();
      return [r.created, r.updated, r.unchanged, r.failed.length];
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  function batch(n) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push({ serviceId: "conformance:n-" + i, name: "N " + i, type: "resource" });
    }
    return list;
  }
  return {
    empty: counts([], true),
    oneHundred: counts(batch(100), true),
    oneHundredAgain: counts(batch(100), true),
    oneHundredAndOne: counts(batch(101), true),
    nothing: counts(undefined, false),
    nullBatch: counts(null, true)
  };
}
