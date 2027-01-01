// Without entities:read or entities:write the matching calls are refused.
function scenario() {
  function attempt(fn) {
    try {
      fn();
      return "allowed";
    } catch (e) {
      return failure(e);
    }
  }
  var item = { serviceId: "conformance:x", name: "X", type: "service" };
  return {
    get: attempt(function () { ctx.entities.get("payments-api"); }),
    list: attempt(function () { ctx.entities.list(); }),
    listMine: attempt(function () { ctx.entities.listMine(); }),
    upsert: attempt(function () { ctx.entities.upsert(item); }),
    upsertMany: attempt(function () { ctx.entities.upsertMany([item]); }),
    remove: attempt(function () { ctx.entities.delete(item.serviceId); })
  };
}
