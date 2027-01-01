// An answer over 64 KB, in fewer characters than that. It is refused, not cut.
function scenario(read) {
  return "é".repeat(32768);
}
