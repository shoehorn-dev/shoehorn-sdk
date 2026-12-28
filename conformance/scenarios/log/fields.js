// A line keeps its fields, in the addon's log and in Shoehorn's: as JSON holds them, the first 20
// by name, a name over 64 bytes left out, a value over 1,024 bytes cut, and 8,192 bytes in all.
function scenario() {
  ctx.log.info("synced", { items: 3, source: "jira" });
  ctx.log.warn("fields that aren't an object", "text");
  ctx.log.info("no fields", null);
  ctx.log.info("an empty object", {});
  ctx.log.error("as JSON holds them", { when: new Date(0), gone: undefined, n: NaN, nested: { a: [1, 2] } });

  var thirty = {};
  for (var i = 29; i >= 0; i--) thirty["f" + String(i).padStart(2, "0")] = i;
  ctx.log.info("thirty fields", thirty);

  // Names are taken in the order of their characters: of these 21, the last one is left out.
  var ordered = { "\uffee": "kept", "\ud83d\ude00": "left out" };
  for (var j = 0; j < 19; j++) ordered["a" + String(j).padStart(2, "0")] = j;
  ctx.log.info("names in order", ordered);

  var named = { ok: 2 };
  named["k".repeat(64)] = "fits";
  named["k".repeat(65)] = "too long";
  named["\u00e4".repeat(33)] = "66 bytes";
  ctx.log.info("a name that is too long", named);

  ctx.log.info("a value that is too long", { body: "b".repeat(5000), nested: { a: "c".repeat(5000) }, small: 1 });
  ctx.log.info("a value of exactly the limit", { v: "x".repeat(1022), w: "x".repeat(1023) });
  ctx.log.info("cut on a character", { value: "a" + "\u00e4".repeat(1000) });

  var heavy = {};
  for (var k = 0; k < 15; k++) heavy["f" + String(k).padStart(2, "0")] = "v".repeat(1000);
  ctx.log.info("more than a line holds", heavy);

  // A value that was cut counts as what is kept of it: seven of these fit, the eighth is past it.
  var cut = {};
  for (var m = 0; m < 9; m++) cut["c" + m] = "w".repeat(5000);
  ctx.log.info("cut values count toward the line", cut);

  ctx.log.info("names Shoehorn uses itself", { level: "forged", msg: "x", addon_id: "other" });
  return "logged";
}
