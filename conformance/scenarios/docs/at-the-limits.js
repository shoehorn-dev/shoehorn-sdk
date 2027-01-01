// Everything a document can hold at its largest is written.
function scenario() {
  function long(n, of) {
    return new Array(n + 1).join(of || "a");
  }
  function names(n, length) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push((i + long(length)).slice(0, length));
    }
    return list;
  }
  function put(change) {
    var doc = { id: "1", title: "T", body: "text", url: "https://wiki.example.com/1" };
    Object.keys(change).forEach(function (key) { doc[key] = change[key]; });
    var r = ctx.docs.upsertMany([doc]);
    return r.failed.length ? r.failed[0].error : "written";
  }
  return {
    id: put({ id: long(255) }),
    idOfAnotherScript: put({ id: long(255, "\u00e9") }),
    title: put({ id: "title", title: long(255, "\u00e9") }),
    body: put({ id: "body", body: long(256 * 1024) }),
    bodyInBytes: put({ id: "bytes", body: long(128 * 1024, "\u00e9") }),
    category: put({ id: "category", category: long(64) }),
    emptyBody: put({ id: "empty", body: "" }),
    url: put({ id: "url", url: "https://wiki.example.com/" + long(2048 - 25) }),
    http: put({ id: "http", url: "http://wiki.example.com/1" }),
    schemeInCapitals: put({ id: "capitals", url: "HTTPS://wiki.example.com/1" }),
    port: put({ id: "port", url: "https://wiki.example.com:8443/a?b=c#d" }),
    names: put({ id: "names", entities: names(50, 255), teams: names(50, 255), tags: names(50, 255) }),
    updatedAtFirst: put({ id: "first", updatedAt: "1970-01-01T00:00:00Z" }),
    updatedAtOffset: put({ id: "offset", updatedAt: "2026-12-30T10:00:00.123+02:00" }),
    lengths: ctx.docs.listMine().documents.map(function (d) {
      return [d.id.length > 20 ? d.id.length : d.id, d.title.length, d.url.length, d.updatedAt];
    })
  };
}
