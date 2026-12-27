// An error status is an answer, not a throw.
function scenario() {
  function get(path) {
    var r = ctx.http.request("GET", "https://api.example.com/" + path);
    return { status: r.status, body: r.body };
  }
  // Only a redirect status with a Location is followed. A Location on another status is a header
  // like any other, and a redirect status without one is the answer.
  var created = ctx.http.request("POST", "https://api.example.com/created", { body: "{}" });
  return {
    noContent: get("empty"),
    notFound: get("missing"),
    serverError: get("broken"),
    createdElsewhere: { status: created.status, body: created.body, headerNames: Object.keys(created.headers).sort(), location: created.headers.location },
    movedNowhere: get("moved-nowhere")
  };
}
