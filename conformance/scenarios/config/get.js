// A config value comes as text, and a key with no value is an empty string.
function scenario() {
  return {
    text: ctx.config.get("region"),
    number: ctx.config.get("max_results"),
    typeOfNumber: typeof ctx.config.get("max_results"),
    notSet: ctx.config.get("nothing"),
    secretField: ctx.config.get("api_token")
  };
}
