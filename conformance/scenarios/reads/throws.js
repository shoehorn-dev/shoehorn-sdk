// What handleRead throws is the addon's own failure.
function scenario(read) {
  ctx.log.warn("about to fail");
  throw new Error("no answer for " + read.name);
}
