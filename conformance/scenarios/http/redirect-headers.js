// What a redirect carries to the next request: the addon's headers, without Authorization and Cookie when the host changes.
function scenario() {
  var headers = { Authorization: "Bearer abc", Cookie: "session=1", "X-Api-Key": "key-1", Accept: "application/json" };
  ctx.http.request("GET", "https://api.example.com/moved", { headers: headers });
  ctx.http.request("GET", "https://api.example.com/to-files", { headers: headers });
  var json = { "Content-Type": "application/json", "X-Api-Key": "key-1" };
  ctx.http.request("POST", "https://api.example.com/see-other", { headers: json, body: "{\"n\":1}" });
  ctx.http.request("POST", "https://api.example.com/repeat", { headers: json, body: "{\"n\":2}" });
  return "sent";
}
