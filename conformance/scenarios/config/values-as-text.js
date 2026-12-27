// What an admin saved as a number, a boolean, a list or an object reaches the addon as text.
function scenario() {
  var out = {};
  ["region", "max_results", "enabled", "ratio", "list", "nested", "empty"].forEach(function (key) {
    out[key] = ctx.config.get(key);
  });
  return out;
}
