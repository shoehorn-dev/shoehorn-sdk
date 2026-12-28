// What ctx.http.request takes without complaint, and what it then sends.
function scenario() {
  var url = "https://api.example.com/items";
  [
    { Body: "spelled Body", HEADERS: { "X-A": "1" }, TimeOut: 2 },
    { body: undefined, headers: undefined, timeout: undefined },
    { body: null, headers: null, timeout: null },
    { timeout: 0 },
    { timeout: -1 },
    { timeout: NaN },
    { timeout: 600 },
    null,
    undefined
  ].forEach(function (options) {
    ctx.http.request("POST", url, options);
  });
  ctx.http.request("POST", url);
  return "sent";
}
