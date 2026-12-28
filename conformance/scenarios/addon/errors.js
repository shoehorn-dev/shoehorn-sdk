// What a failed ctx call throws: an Error whose message and code are its own properties. An error
// the addon throws itself has no code.
function scenario() {
  function shape(call) {
    try {
      call();
      return "no throw";
    } catch (e) {
      return { isError: e instanceof Error, name: e.name, message: e.message, code: e.code, hasCode: "code" in e, keys: Object.keys(e).sort() };
    }
  }
  return {
    fromTheHost: shape(function () {
      ctx.http.request("TRACE", "https://api.example.com/items");
    }),
    fromACheckInTheSandbox: shape(function () {
      ctx.http.request("GET", "https://api.example.com/items", { body: {} });
    }),
    theAddonsOwn: shape(function () {
      throw new Error("mine");
    })
  };
}
