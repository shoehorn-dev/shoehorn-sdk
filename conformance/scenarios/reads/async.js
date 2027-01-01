// An async answer, and a write that is tried after the wait.
async function scenario(read) {
  var name = await Promise.resolve(read.name);
  try {
    ctx.state.set("asked", name);
    return "written";
  } catch (e) {
    return name + ": " + failure(e);
  }
}
