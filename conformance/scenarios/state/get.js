// What an earlier run stored comes back, and a key that isn't set is null.
function scenario() {
  return {
    fromAnEarlierRun: ctx.state.get("cursor"),
    notSet: ctx.state.get("nothing"),
    typeOfNotSet: typeof ctx.state.get("nothing")
  };
}
