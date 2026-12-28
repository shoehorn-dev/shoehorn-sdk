// A request that goes out and fails throws UPSTREAM, whatever went wrong on the way. A status the
// API answered with is no failure.
function scenario() {
  function attempt(path) {
    try {
      return ctx.http.request("GET", "https://api.example.com/" + path).status;
    } catch (e) {
      return failure(e);
    }
  }
  return {
    timeout: attempt("fails/timeout"),
    nameWithoutAnAddress: attempt("fails/dns"),
    connection: attempt("fails/connection"),
    aStatusIsAnAnswer: attempt("broken")
  };
}
