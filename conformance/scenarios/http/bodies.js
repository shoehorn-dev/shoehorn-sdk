// What the body of an answer becomes: JSON is parsed whatever the content type says, anything else is text.
function scenario() {
  function body(path) {
    return ctx.http.request("GET", "https://api.example.com/" + path).body;
  }
  return {
    text: body("text"),
    jsonSentAsText: body("json-as-text"),
    quotedString: body("quoted"),
    number: body("number"),
    empty: body("empty")
  };
}
