// An async handler's answer is what its promise settles with.
async function scenario() {
  var first = await Promise.resolve(ctx.config.get("region"));
  var second = await new Promise(function (done) {
    setTimeout(function () { done("later"); }, 5);
  });
  return { first: first, second: second };
}
