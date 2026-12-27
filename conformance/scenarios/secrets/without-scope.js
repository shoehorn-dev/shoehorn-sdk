// Without secrets:read every call is refused.
function scenario() {
  function attempt(fn) {
    try {
      return fn();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    get: attempt(function () { return ctx.secrets.get("api_token"); }),
    list: attempt(function () { return ctx.secrets.list(); })
  };
}
