// Changes a value by a function, which runs again when the key was changed meanwhile.
function scenario() {
  function attempt(change) {
    try {
      return { gave: ctx.state.update("key", change) };
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  var calls = 0;
  var answers = {
    aNewKey: attempt(function (was) { return [was]; }),
    changedMeanwhile: attempt(function (was) {
      calls += 1;
      if (calls === 1) ctx.state.set("key", ["other"]);
      return was.concat("mine");
    }),
    calls: calls,
    undefinedLeavesIt: attempt(function () {}),
    stored: ctx.state.get("key"),
    noFunction: attempt("text"),
    asyncFunction: attempt(async function () { return 1; }),
    notJSON: attempt(function () { return function () {}; }),
    itsOwnError: attempt(function () { throw new Error("mine"); })
  };
  var n = 0;
  answers.neverTheSame = attempt(function () { n += 1; ctx.state.set("key", n); return "x"; });
  answers.tries = n;
  try {
    ctx.state.update("", function () { return 1; });
  } catch (e) {
    answers.emptyKey = "threw: " + failure(e);
  }
  return answers;
}
