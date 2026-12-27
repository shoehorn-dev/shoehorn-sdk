// btoa encodes a string's UTF-8 bytes, and atob reads them back.
function scenario() {
  function attempt(fn) {
    try {
      return fn();
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  return {
    ascii: btoa("hello"),
    accents: btoa("h\u00e9llo"),
    emoji: btoa("\ud83d\ude00"),
    withNul: btoa("a\u0000b"),
    empty: btoa(""),
    noArgument: btoa(),
    number: btoa(42),
    back: atob("aMOpbGxv"),
    backWithNul: atob("YQBi") === "a\u0000b",
    spacesAndNoPadding: atob(" aGVs\nbG8 "),
    emptyBack: atob(""),
    notBase64: attempt(function () { return atob("a*b"); }),
    notText: attempt(function () { return atob("/w=="); })
  };
}
