// A document that says the same in another way isn't a change: blanks around a title or a name, a
// name given twice, a category in capitals, a time in another zone.
function scenario() {
  function put(change) {
    var doc = {
      id: "98310",
      title: "Payments at night",
      body: "# Who to call",
      url: "https://wiki.example.com/pages/98310",
      updatedAt: "2026-12-30T10:00:00Z",
      category: "runbook",
      entities: ["payments-api", "billing-lib"],
      teams: ["payments"],
      tags: ["oncall"]
    };
    Object.keys(change).forEach(function (key) { doc[key] = change[key]; });
    var r = ctx.docs.upsertMany([doc]);
    return r.created ? "created" : r.updated ? "updated" : r.unchanged ? "unchanged" : r.failed[0].error;
  }
  return [
    ["the first time", put({})],
    ["the same", put({})],
    ["blanks around the title", put({ title: "  Payments at night " })],
    ["blanks around names", put({ entities: [" payments-api", "billing-lib "], tags: [" oncall "] })],
    ["a name twice", put({ teams: ["payments", "payments"] })],
    ["category in capitals", put({ category: "Runbook" })],
    ["the time in another zone", put({ updatedAt: "2026-12-30T11:00:00+01:00" })],
    ["names in another order", put({ entities: ["billing-lib", "payments-api"] })],
    ["back again", put({})],
    ["another time", put({ updatedAt: "2026-12-30T10:00:01Z" })],
    ["no time", put({ updatedAt: undefined })],
    ["no time, as null", put({ updatedAt: null })],
    ["no names", put({ updatedAt: undefined, entities: [], teams: null, tags: undefined })],
    ["no category", put({ updatedAt: undefined, entities: [], teams: [], tags: [], category: "" })],
    ["another link", put({ url: "https://wiki.example.com/pages/98310/" })],
    ["another title", put({ title: "Payments at Night" })],
    ["a blank at the end of the text", put({ title: "Payments at Night", body: "# Who to call " })]
  ];
}
