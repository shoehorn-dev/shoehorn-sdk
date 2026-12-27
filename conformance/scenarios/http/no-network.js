// Without network permissions every request is refused.
function scenario() {
  try {
    ctx.http.request("GET", "https://api.example.com/items");
    return "sent";
  } catch (e) {
    return failure(e);
  }
}
