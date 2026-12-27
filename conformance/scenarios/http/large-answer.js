// An answer over 1 MB throws RESPONSE_TOO_LARGE, and nothing of it arrives. One of exactly 1 MB
// arrives whole.
function scenario() {
  function sizeOf(path) {
    try {
      return ctx.http.request("GET", "https://api.example.com/" + path).body.length;
    } catch (e) {
      return failure(e);
    }
  }
  return { atTheLimit: sizeOf("at-the-limit"), overTheLimit: sizeOf("over-the-limit") };
}
