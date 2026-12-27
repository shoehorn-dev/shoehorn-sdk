// A message over 4096 bytes is cut.
function scenario() {
  ctx.log.info("x".repeat(5000));
  ctx.log.info("\u00e9".repeat(3000));
  return "logged";
}
