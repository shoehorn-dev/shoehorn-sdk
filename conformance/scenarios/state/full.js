// An addon keeps at most 100 keys.
function scenario() {
  for (var i = 0; i < 99; i++) {
    ctx.state.set("key-" + i, i);
  }
  function attempt(key) {
    try {
      ctx.state.set(key, true);
      return "stored";
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  var oneTooMany = attempt("key-100");
  var aKeyThatExists = attempt("key-5");
  ctx.state.delete("key-0");
  return { oneTooMany: oneTooMany, aKeyThatExists: aKeyThatExists, afterADelete: attempt("key-100") };
}
