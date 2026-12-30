// A secret with hosts: Shoehorn puts it in the header, on requests and redirects to those hosts.
function scenario() {
  ctx.http.request("GET", "https://api.example.com/items", {
    headers: { Accept: "application/json" },
    secretHeaders: {
      "PRIVATE-TOKEN": { secret: "api_token" },
      "X-Auth": { secret: "api_token", prefix: "Bearer " },
      Authorization: { secret: "api_token", username: "bot@example.com" },
      "X-Left-Out": undefined
    }
  });
  ctx.http.request("GET", "https://api.example.com/moved", { secretHeaders: { "X-Key": { secret: "api_token" } } });
  ctx.http.request("GET", "https://api.example.com/to-files", {
    headers: { "X-Own": "1" },
    secretHeaders: { "X-Key": { secret: "api_token" } }
  });
  return "sent";
}
