// Logging never throws. Fields that can't be written as JSON are left out, and a message that
// can't be shown as text is replaced. The line is logged either way.
function scenario() {
  var loop = {};
  loop.self = loop;
  ctx.log.error("fields that hold themselves", loop);
  ctx.log.warn("a BigInt in the fields", { n: BigInt(10) });
  ctx.log.info("a function for fields", function () {});
  ctx.log.info(Object.create(null), { kept: true });
  return "logged";
}
