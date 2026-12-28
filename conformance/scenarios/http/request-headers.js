// Headers an addon may not set, and names and values HTTP doesn't allow.
function scenario() {
  var url = "https://api.example.com/items";
  function attempt(headers) {
    try {
      ctx.http.request("GET", url, { headers: headers });
      return "sent";
    } catch (e) {
      return failure(e);
    }
  }
  return {
    host: attempt({ Host: "example.com" }),
    contentLength: attempt({ "content-length": "5" }),
    transferEncoding: attempt({ "Transfer-Encoding": "chunked" }),
    connection: attempt({ Connection: "close" }),
    spaceInName: attempt({ "X A": "1" }),
    emptyName: attempt({ "": "1" }),
    newlineInValue: attempt({ "X-A": "one\r\nX-B: two" }),
    nulInValue: attempt({ "X-A": "one\u0000" }),
    tabInValue: attempt({ "X-A": "one\ttwo" }),
    accentInValue: attempt({ "X-A": "h\u00e9llo" }),
    userAgent: attempt({ "User-Agent": "my-addon/1.0" })
  };
}
