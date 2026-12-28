// A redirect is followed when the manifest lists where it leads, with the method that hop uses.
function scenario() {
  function attempt(method, path) {
    try {
      var r = ctx.http.request(method, "https://api.example.com/" + path);
      return { status: r.status, body: r.body };
    } catch (e) {
      return failure(e);
    }
  }
  return {
    followed: attempt("GET", "moved"),
    toAHostThatIsNotListed: attempt("GET", "elsewhere"),
    postBecomesGet: attempt("POST", "see-other"),
    postKeptForAHostThatOnlyTakesGet: attempt("POST", "keep-method")
  };
}
