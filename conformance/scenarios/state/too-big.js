// A value is at most 64 KB as JSON, counted in bytes.
function scenario() {
  function attempt(value) {
    try {
      ctx.state.set("big", value);
      return "stored";
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    atTheLimit: attempt("x".repeat(64 * 1024 - 2)),
    oneByteOver: attempt("x".repeat(64 * 1024 - 1)),
    fewerCharactersButMoreBytes: attempt("\u00e5".repeat(40000))
  };
}
