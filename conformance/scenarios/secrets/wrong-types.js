// A secret key that isn't text is refused with a message that says so.
function scenario() {
  function get(key) {
    try {
      ctx.secrets.get(key);
      return "no throw";
    } catch (e) {
      return failure(e);
    }
  }
  var circular = {};
  circular.self = circular;
  return {
    number: get(5),
    object: get({}),
    array: get(["api_token"]),
    boolean: get(true),
    valueJsonCannotHold: get(circular)
  };
}
