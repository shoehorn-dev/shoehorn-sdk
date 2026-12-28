// Names every object has, and keys that aren't text, are keys with no value.
function scenario() {
  var proto = "__pro" + "to__";
  return [
    ctx.config.get("toString"),
    ctx.config.get("constructor"),
    ctx.config.get("hasOwnProperty"),
    ctx.config.get(proto),
    ctx.config.get(""),
    ctx.config.get(5),
    ctx.config.get(null),
    ctx.config.get(undefined),
    ctx.config.get()
  ];
}
