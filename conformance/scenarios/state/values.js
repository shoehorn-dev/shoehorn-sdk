// What can be stored, and what a value turns into.
function scenario() {
  function roundTrip(value) {
    try {
      ctx.state.set("v", value);
      return ctx.state.get("v");
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  function setWithoutAValue() {
    try {
      ctx.state.set("v");
      return "stored";
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    text: roundTrip("text"),
    emptyText: roundTrip(""),
    zero: roundTrip(0),
    fraction: roundTrip(1.5),
    no: roundTrip(false),
    nothing: roundTrip(null),
    list: roundTrip([1, "two", null]),
    emptyObject: roundTrip({}),
    notANumber: roundTrip(NaN),
    date: roundTrip(new Date(0)),
    undefinedInside: roundTrip({ a: undefined, b: [undefined] }),
    undefinedValue: roundTrip(undefined),
    functionValue: roundTrip(function () {}),
    noValue: setWithoutAValue()
  };
}
