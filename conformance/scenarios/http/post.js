// What an addon sets is what goes out: numbers and booleans in headers as text, undefined left out.
function scenario() {
  var r = ctx.http.request("POST", "https://api.example.com/items", {
    body: JSON.stringify({ name: "Three" }),
    headers: { "Content-Type": "application/json", "X-Attempt": 2, "X-Dry-Run": false, "X-Skipped": undefined, Authorization: "Bearer abc" },
    timeout: 2.5
  });
  return { status: r.status, body: r.body };
}
