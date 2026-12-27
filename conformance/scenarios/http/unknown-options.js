// An option Shoehorn doesn't know is ignored, with one warning per name in the addon's log.
function scenario() {
  var url = "https://api.example.com/items";
  ctx.http.request("GET", url, { timeoutMs: 100, retries: 3 });
  ctx.http.request("GET", url, { timeoutMs: 100, query: { page: 2 } });
  return "sent";
}
