// A stored value comes back as a copy.
function scenario() {
  var value = { page: 4, seen: ["a", "\u00e5"], nested: { done: false, nothing: null } };
  var setReturns = typeof ctx.state.set("progress", value);
  value.page = 99;
  var first = ctx.state.get("progress");
  var pageRead = first.page;
  first.page = 100;
  return { setReturns: setReturns, pageRead: pageRead, again: ctx.state.get("progress") };
}
