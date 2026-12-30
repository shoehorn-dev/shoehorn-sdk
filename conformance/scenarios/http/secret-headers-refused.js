// What secretHeaders doesn't take. Nothing is sent.
function scenario() {
  var url = "https://api.example.com/items";
  function attempt(secretHeaders, headers, target) {
    try {
      ctx.http.request("GET", target || url, { headers: headers, secretHeaders: secretHeaders });
      return "sent";
    } catch (e) {
      return failure(e);
    }
  }
  return {
    otherHost: attempt({ "X-Key": { secret: "api_token" } }, {}, "https://files.example.com/v1/report"),
    withoutHosts: attempt({ "X-Key": { secret: "free" } }),
    undeclared: attempt({ "X-Key": { secret: "other" } }),
    notSet: attempt({ "X-Key": { secret: "webhook_secret" } }),
    forbidden: attempt({ Host: { secret: "api_token" } }),
    repeatedHeader: attempt({ "X-Request-ID": { secret: "api_token" } }),
    idempotencyKey: attempt({ "Idempotency-Key": { secret: "api_token" } }),
    badName: attempt({ "a b": { secret: "api_token" } }),
    twice: attempt({ "X-Key": { secret: "api_token" } }, { "x-key": "1" }),
    colon: attempt({ "X-Key": { secret: "api_token", username: "a:b" } }),
    badPrefix: attempt({ "X-Key": { secret: "api_token", prefix: "a\nb" } }),
    badUsername: attempt({ "X-Key": { secret: "api_token", username: "\u00e5sa" } }),
    both: attempt({ "X-Key": { secret: "api_token", username: "a", prefix: "b" } }),
    asText: attempt({ "X-Key": "api_token" }),
    asList: attempt([]),
    noSecret: attempt({ "X-Key": {} }),
    numberPrefix: attempt({ "X-Key": { secret: "api_token", prefix: 1 } }),
    unknownField: attempt({ "X-Key": { secret: "api_token", suffix: "x" } }),
    otherCase: attempt({ "X-Key": { secret: "api_token" }, "x-key": { secret: "api_token" } }),
    lineBreak: attempt({ "X-Key": { secret: "multi_line" } }),
    firstByName: attempt({ "X-Key-B": { secret: "other" }, "X-Key-A": { secret: "free" } })
  };
}
