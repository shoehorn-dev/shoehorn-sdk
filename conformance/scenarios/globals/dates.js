// Dates as text, and the time zone the sandbox runs in.
function scenario() {
  var date = new Date(Date.UTC(2026, 0, 2, 3, 4, 5, 678));
  var wholeSecond = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));
  return {
    iso: date.toISOString(),
    isoOfAWholeSecond: wholeSecond.toISOString(),
    json: JSON.stringify({ at: wholeSecond }),
    parsed: new Date("2026-01-02T03:04:05Z").getTime(),
    parsedDateOnly: new Date("2026-01-02").getTime(),
    minutesFromUtc: new Date(0).getTimezoneOffset(),
    typeOfNow: typeof Date.now()
  };
}
