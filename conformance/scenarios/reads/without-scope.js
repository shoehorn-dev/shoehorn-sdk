// A scope the manifest doesn't ask for is missing in a read too, and that is what it says.
function scenario(read) {
  function attempt(fn) {
    try {
      return fn();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    upsert: attempt(function () { return ctx.entities.upsert({ serviceId: "conformance:x", name: "X", type: "service" }); }),
    docs: attempt(function () { return ctx.docs.delete("1"); })
  };
}
