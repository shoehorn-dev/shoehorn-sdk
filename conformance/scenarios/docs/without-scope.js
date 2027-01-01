// Without docs:write every ctx.docs call is refused, before anything looks at its arguments.
// entities:write doesn't stand in for it.
function scenario() {
  function attempt(call) {
    try {
      call();
      return "allowed";
    } catch (e) {
      return failure(e);
    }
  }
  return {
    upsertMany: attempt(function () { ctx.docs.upsertMany([]); }),
    upsertManyText: attempt(function () { ctx.docs.upsertMany("x"); }),
    listMine: attempt(function () { ctx.docs.listMine(); }),
    remove: attempt(function () { ctx.docs.delete("1"); }),
    removeNumber: attempt(function () { ctx.docs.delete(5); })
  };
}
