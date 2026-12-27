// Keys Shoehorn refuses.
function scenario() {
  function attempt(key) {
    try {
      ctx.state.set(key, 1);
      return "stored";
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  function getWithoutAKey() {
    try {
      return ctx.state.get();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  function deleteWithAnEmptyKey() {
    try {
      ctx.state.delete("");
      return "deleted";
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    empty: attempt(""),
    longest: attempt("k".repeat(128)),
    tooLong: attempt("k".repeat(129)),
    longestCountedInCharacters: attempt("\u00e5".repeat(128)),
    control: attempt("a\u0001b"),
    newline: attempt("a\nb"),
    spacesAndSlashes: attempt("sync / page 2"),
    number: attempt(5),
    missing: attempt(),
    nullKey: attempt(null),
    objectKey: attempt({ a: 1 }),
    getWithoutAKey: getWithoutAKey(),
    deleteWithAnEmptyKey: deleteWithAnEmptyKey()
  };
}
