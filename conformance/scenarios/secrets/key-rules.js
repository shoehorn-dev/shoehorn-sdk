// Keys Shoehorn refuses.
function scenario() {
  function attempt(key) {
    try {
      return ctx.secrets.get(key);
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    empty: attempt(""),
    longest: attempt("k".repeat(128)),
    tooLong: attempt("k".repeat(129)),
    slash: attempt("a/b"),
    backslash: attempt("a\\b"),
    dots: attempt("a..b"),
    control: attempt("a\u0001b"),
    del: attempt("a\u007fb"),
    space: attempt("a b"),
    missing: attempt(),
    nullKey: attempt(null)
  };
}
