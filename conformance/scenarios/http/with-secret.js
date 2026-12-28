// The usual call: a secret in a header.
function scenario() {
  var r = ctx.http.request("GET", "https://api.example.com/items", {
    headers: { Authorization: "Bearer " + ctx.secrets.get("api_token") }
  });
  return r.body.items.length;
}
