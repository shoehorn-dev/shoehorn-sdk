// A promise that rejects is a throw.
async function scenario() {
  await Promise.resolve();
  throw new Error("the other system is down");
}
