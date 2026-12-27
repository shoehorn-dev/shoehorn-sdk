// ctx.shoehorn says which Shoehorn runs the addon: one key, a string.
function scenario() {
  return { shoehorn: ctx.shoehorn, kind: typeof ctx.shoehorn.version };
}
