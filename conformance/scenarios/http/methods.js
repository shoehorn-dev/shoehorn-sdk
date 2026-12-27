// The method is upper-cased, and only GET, POST, PUT, PATCH and DELETE exist.
function scenario() {
  var items = "https://api.example.com/items";
  function attempt(method) {
    try {
      return ctx.http.request(method, items).status;
    } catch (e) {
      return failure(e);
    }
  }
  return {
    lowerCase: attempt("get"),
    mixedCase: attempt("Post"),
    head: attempt("HEAD"),
    options: attempt("OPTIONS"),
    trace: attempt("TRACE"),
    empty: attempt("")
  };
}
