// Each level writes one line to the addon's log.
function scenario() {
  ctx.log.debug("a debug line");
  ctx.log.info("an info line");
  ctx.log.warn("a warn line");
  ctx.log.error("an error line");
  return typeof ctx.log.info("the call returns nothing");
}
