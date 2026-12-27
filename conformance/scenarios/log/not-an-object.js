// What is passed where the fields go and is no object isn't kept, and the line says that something
// was passed. An Error keeps its message and its code: neither is enumerable, so it would be
// written as {}. Nothing, null and an empty object are a line without fields.
function scenario() {
  ctx.log.error("a text", "timeout");
  ctx.log.error("a list", ["x", 1]);
  ctx.log.error("a number", 42);
  ctx.log.error("an error", new Error("boom"));
  ctx.log.error("a coded error", Object.assign(new TypeError("no answer"), { code: "UPSTREAM" }));
  ctx.log.info("nothing");
  ctx.log.info("null", null);
  ctx.log.info("an empty object", {});
  return "logged";
}
