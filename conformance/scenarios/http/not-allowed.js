// A URL or a method the manifest doesn't list is refused before anything is sent.
function scenario() {
  function attempt(method, url) {
    try {
      return ctx.http.request(method, url).status;
    } catch (e) {
      return failure(e);
    }
  }
  return {
    otherHost: attempt("GET", "https://other.example.org/items"),
    subdomain: attempt("GET", "https://eu.api.example.com/items"),
    plainHttp: attempt("GET", "http://api.example.com/items"),
    otherPort: attempt("GET", "https://api.example.com:8443/items"),
    samePortWritten: attempt("GET", "https://api.example.com:443/items"),
    outsideThePath: attempt("GET", "https://files.example.com/v2/report"),
    insideThePath: attempt("GET", "https://files.example.com/v1/report"),
    thePathItself: attempt("GET", "https://files.example.com/v1"),
    aPathThatOnlyStartsTheSame: attempt("GET", "https://files.example.com/v10/report"),
    backOutOfThePath: attempt("GET", "https://files.example.com/v1/../v2/report"),
    methodNotListed: attempt("DELETE", "https://api.example.com/items"),
    methodNotListedForThatHost: attempt("POST", "https://files.example.com/v1/report"),
    notAUrl: attempt("GET", "items"),
    nameAndPassword: attempt("GET", "https://someone:hunter2@api.example.com/items")
  };
}
