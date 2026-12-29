// A secret that checks webhooks can't be read. Its name is still listed.
function scenario() {
  var read;
  try {
    read = ctx.secrets.get("webhook_secret");
  } catch (e) {
    read = failure(e);
  }
  return { read: read, names: ctx.secrets.list() };
}
