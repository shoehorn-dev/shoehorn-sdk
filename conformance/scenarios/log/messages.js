// A message that isn't text is written as text.
function scenario() {
  ctx.log.info(42);
  ctx.log.info(true);
  ctx.log.info(null);
  ctx.log.info(undefined);
  ctx.log.info({ a: 1 });
  ctx.log.info(["a", "b"]);
  ctx.log.info("");
  ctx.log.info();
  ctx.log.info("line one\nline two");
  return "logged";
}
