// A key the manifest doesn't declare still answers what is stored, with one warning per key in the addon's log.
function scenario() {
  return [
    ctx.secrets.get("legacy_key"),
    ctx.secrets.get("legacy_key"),
    ctx.secrets.get("never_heard_of"),
    ctx.secrets.get("toString"),
    ctx.secrets.get("api_token")
  ];
}
