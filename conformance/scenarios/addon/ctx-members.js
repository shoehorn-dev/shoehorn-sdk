// Every member of ctx, by name.
function scenario() {
  var members = {};
  Object.keys(ctx).sort().forEach(function (name) {
    members[name] = Object.keys(ctx[name]).sort();
  });
  return members;
}
