// limit and offset page through the list, and total counts every match.
function scenario() {
  var batch = [];
  for (var i = 0; i < 100; i++) {
    batch.push({ serviceId: "conformance:page-" + (i < 10 ? "00" : "0") + i, name: "Page " + i, type: "component" });
  }
  ctx.entities.upsertMany(batch);
  ctx.entities.upsert({ serviceId: "conformance:page-100", name: "Page 100", type: "component" });
  function page(filter) {
    var r = ctx.entities.list(filter);
    return { count: r.entities.length, total: r.total };
  }
  return {
    defaultLimit: page({ type: "component" }),
    limitOf10: page({ type: "component", limit: 10 }),
    secondPage: page({ type: "component", limit: 10, offset: 10 }),
    lastPage: page({ type: "component", limit: 10, offset: 95 }),
    limitOverTheMost: page({ type: "component", limit: 1000 }),
    limitOfZero: page({ type: "component", limit: 0 }),
    negativeLimit: page({ type: "component", limit: -5 }),
    negativeOffset: page({ type: "component", limit: 10, offset: -3 }),
    pastTheEnd: page({ type: "component", limit: 10, offset: 500 })
  };
}
