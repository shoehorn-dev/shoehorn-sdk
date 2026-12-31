// Which times updatedAt takes, and how listMine writes them.
function scenario() {
  var times = [
    "2026-12-30T10:00:00Z",
    "2026-12-30T10:00:00.1Z",
    "2026-12-30T10:00:00.123456Z",
    "2026-12-30T10:00:00,5Z",
    "2026-12-30T1:00:00Z",
    "2026-12-30T10:00:00+02:00",
    "2026-12-30T00:30:00+05:45",
    "2026-12-30T10:00:00-00:00",
    "2026-12-30T10:00:00+24:00",
    "2026-12-30T10:00:00+25:00",
    "2026-12-30T10:00:00+01:60",
    "2026-12-30T10:00:00+01:61",
    "2026-12-30T10:00:00+0100",
    "2026-12-30T10:00:00+01",
    "2026-12-30T10:00:00.Z",
    "2026-12-30T10:00Z",
    "2026-12-30T24:00:00Z",
    "2026-12-30T23:60:00Z",
    "2026-12-30T23:59:60Z",
    "2026-12-30t10:00:00z",
    "2026-12-30 10:00:00Z",
    " 2026-12-30T10:00:00Z",
    "2026-13-01T10:00:00Z",
    "2026-00-10T10:00:00Z",
    "2026-04-31T10:00:00Z",
    "2028-02-29T10:00:00Z",
    "2026-02-29T10:00:00Z",
    "1970-01-01T00:30:00+01:00",
    "1969-12-31T23:30:00-01:00",
    "9999-12-31T23:59:59Z",
    "9999-12-31T23:59:59-01:00",
    "12026-12-30T10:00:00Z",
    "1767088800000"
  ];
  var r = ctx.docs.upsertMany(times.map(function (time, i) {
    return { id: "d" + (100 + i), title: "T", body: "", url: "https://wiki.example.com/1", updatedAt: time };
  }));
  var refused = {};
  r.failed.forEach(function (f) {
    refused[f.index] = f.code;
  });
  var kept = {};
  ctx.docs.listMine({ limit: 100 }).documents.forEach(function (d) {
    kept[d.id] = d.updatedAt;
  });
  return times.map(function (time, i) {
    return [time, refused[i] || kept["d" + (100 + i)]];
  });
}
