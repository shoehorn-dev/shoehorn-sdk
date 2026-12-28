// delete removes a key, and a key that isn't set is fine.
function scenario() {
  var before = ctx.state.get("cursor");
  var returns = typeof ctx.state.delete("cursor");
  ctx.state.delete("was-never-set");
  return { before: before, returns: returns, after: ctx.state.get("cursor") };
}
