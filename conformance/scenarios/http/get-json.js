// A JSON answer is parsed, header names are lower-cased, and the headers Shoehorn keeps back are gone.
function scenario() {
  var r = ctx.http.request("GET", "https://api.example.com/items");
  return {
    keys: Object.keys(r).sort(),
    status: r.status,
    body: r.body,
    headerNames: Object.keys(r.headers).sort(),
    retryAfter: r.headers["retry-after"],
    oldSpelling: r.headers["Retry-After"]
  };
}
