// What handleRead gets, and that it can look things up to answer.
function scenario(read) {
  var res = ctx.http.request("GET", "https://api.example.com/items");
  ctx.log.info("asked", { read: read.name });
  return { read: read, fields: Object.keys(read).sort(), region: ctx.config.get("region"), items: res.body.items.length };
}
