// A secret that is set comes as its value. One that isn't set is an empty string.
function scenario() {
  return {
    set: ctx.secrets.get("api_token"),
    declaredButNotSet: ctx.secrets.get("webhook_secret"),
    typeOfNotSet: typeof ctx.secrets.get("webhook_secret")
  };
}
