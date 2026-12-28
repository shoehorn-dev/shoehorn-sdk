// A request body over 5 MB is refused.
function scenario() {
  try {
    ctx.http.request("POST", "https://api.example.com/items", { body: "x".repeat(5 * 1024 * 1024 + 1) });
    return "sent";
  } catch (e) {
    return failure(e);
  }
}
