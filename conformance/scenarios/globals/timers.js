// Timers run while the handler does, when it waits for them.
async function scenario() {
  var order = [];
  await new Promise(function (done) {
    setTimeout(function () { order.push("after 30 ms"); done(); }, 30);
    setTimeout(function () { order.push("after 5 ms"); }, 5);
    queueMicrotask(function () { order.push("microtask"); });
    order.push("first");
  });
  var cancelled = setTimeout(function () { order.push("cancelled"); }, 1);
  clearTimeout(cancelled);
  await new Promise(function (done) { setTimeout(done, 10); });
  return order;
}
