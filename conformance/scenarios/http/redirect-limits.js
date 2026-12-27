// A call sends five requests at most: the first and four redirects. None goes to plain HTTP.
function scenario() {
  function attempt(path) {
    try {
      return ctx.http.request("GET", "https://api.example.com/" + path).status;
    } catch (e) {
      return failure(e);
    }
  }
  return {
    withoutAnEnd: attempt("loop"),
    toPlainHttp: attempt("to-http")
  };
}
