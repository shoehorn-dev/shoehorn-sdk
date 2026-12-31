// What a document can't be, and the reason each one comes back with. Nothing here is written.
function scenario() {
  function long(n) {
    return new Array(n + 1).join("a");
  }
  function names(n) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push("n" + i);
    }
    return list;
  }
  function why(change) {
    var doc = { id: "1", title: "T", body: "text", url: "https://wiki.example.com/1" };
    Object.keys(change).forEach(function (key) {
      if (change[key] === undefined) {
        delete doc[key];
      } else {
        doc[key] = change[key];
      }
    });
    var r = ctx.docs.upsertMany([doc]);
    var f = r.failed[0];
    return f ? [f.index, f.id.length > 20 ? f.id.length : f.id, f.code + ": " + f.error] : "written";
  }
  return {
    noId: why({ id: undefined }),
    emptyId: why({ id: "" }),
    idTooLong: why({ id: long(256) }),
    idWithALineBreak: why({ id: "a\nb" }),
    noTitle: why({ title: undefined }),
    blankTitle: why({ title: " \t" }),
    titleTooLong: why({ title: long(256) }),
    noBody: why({ body: undefined }),
    nullBody: why({ body: null }),
    bodyWithAZero: why({ body: "a\u0000b" }),
    titleWithAZero: why({ title: "a\u0000b" }),
    bodyTooLong: why({ body: long(256 * 1024 + 1) }),
    bodyTooLongInBytes: why({ body: new Array(128 * 1024 + 2).join("\u00e9") }),
    noUrl: why({ url: undefined }),
    emptyUrl: why({ url: "" }),
    urlTooLong: why({ url: "https://wiki.example.com/" + long(2048 - 24) }),
    urlWithoutAHost: why({ url: "https://" }),
    urlOfAnotherKind: why({ url: "ftp://wiki.example.com/1" }),
    urlWithAScript: why({ url: "javascript:alert(1)" }),
    urlWithoutAScheme: why({ url: "wiki.example.com/1" }),
    urlWithOnlyAPath: why({ url: "/pages/1" }),
    urlWithAPassword: why({ url: "https://ann:secret@wiki.example.com/1" }),
    urlWithAUser: why({ url: "https://ann@wiki.example.com/1" }),
    updatedAtADate: why({ updatedAt: "2026-12-30" }),
    updatedAtText: why({ updatedAt: "yesterday" }),
    updatedAtNoZone: why({ updatedAt: "2026-12-30T10:00:00" }),
    updatedAtNoSuchDay: why({ updatedAt: "2026-02-30T10:00:00Z" }),
    updatedAtTooEarly: why({ updatedAt: "1969-12-31T23:59:59Z" }),
    categoryWithASpace: why({ category: "run book" }),
    categoryReserved: why({ category: "_other" }),
    categoryWithADottedI: why({ category: "\u0130nfra" }),
    categoryWithAKelvinSign: why({ category: "\u212Aubernetes" }),
    categoryTooLong: why({ category: new Array(66).join("a") }),
    entitiesTooMany: why({ entities: names(51) }),
    teamsEmptyName: why({ teams: ["a", " "] }),
    tagTooLong: why({ tags: [long(256)] }),
    tagWithALineBreak: why({ tags: ["a\nb"] }),
    unknownField: why({ content: "text" }),
    entityField: why({ serviceId: "conformance:1" }),
    twoReasons: why({ title: "", url: "" })
  };
}
