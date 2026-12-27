// console.log writes to the addon's log at info. The sandbox has no other console method.
function scenario() {
  console.log("plain");
  console.log("several", 1, true, null);
  console.log({ a: 1 }, ["x", "y"]);
  return Object.keys(console).sort();
}
