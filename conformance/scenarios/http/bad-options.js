// An option Shoehorn can't use is refused before anything is sent.
function scenario() {
  var url = "https://api.example.com/items";
  function attempt(method, target, options) {
    try {
      ctx.http.request(method, target, options);
      return "sent";
    } catch (e) {
      return failure(e);
    }
  }
  return {
    objectBody: attempt("POST", url, { body: { a: 1 } }),
    arrayBody: attempt("POST", url, { body: [1] }),
    numberBody: attempt("POST", url, { body: 5 }),
    booleanBody: attempt("POST", url, { body: false }),
    typedArrayBody: attempt("POST", url, { body: new Uint8Array([1]) }),
    nullHeader: attempt("GET", url, { headers: { "X-A": null } }),
    objectHeader: attempt("GET", url, { headers: { "X-A": {} } }),
    arrayHeader: attempt("GET", url, { headers: { "X-A": ["1"] } }),
    nanHeader: attempt("GET", url, { headers: { "X-A": NaN } }),
    headersAsArray: attempt("GET", url, { headers: [["X-A", "1"]] }),
    headersAsMap: attempt("GET", url, { headers: new Map([["X-A", "1"]]) }),
    headersAsText: attempt("GET", url, { headers: "X-A: 1" }),
    textTimeout: attempt("GET", url, { timeout: "10" }),
    optionsAsText: attempt("GET", url, "body"),
    optionsAsArray: attempt("GET", url, [1]),
    optionsAsNumber: attempt("GET", url, 0),
    urlMissing: attempt("GET"),
    urlAsObject: attempt("GET", { url: url }),
    methodMissing: attempt(undefined, url),
    nulInUrl: attempt("GET", url + "\u0000tail")
  };
}
