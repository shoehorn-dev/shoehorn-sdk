// A secret with hosts can't be read. Its name is still listed.
function scenario() {
  var read;
  try {
    read = ctx.secrets.get("api_token");
  } catch (e) {
    read = failure(e);
  }
  return { read: read, names: ctx.secrets.list() };
}
