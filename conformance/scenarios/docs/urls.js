// Which links a document can have. Every one is asked about in a document of its own.
function scenario() {
  var links = [
    "https://wiki.example.com",
    "HTTPS://Wiki.Example.com/A",
    "hTTp://wiki.example.com/a",
    "https://wiki.example.com:8443/a",
    "https://wiki.example.com:/a",
    "https://wiki.example.com/a b",
    "https://wiki.example.com/a?q=%zz",
    "https://wiki.example.com/a?q=a@b",
    "https://wiki.example.com/a@b",
    "https://wiki.example.com/caf\u00e9#top",
    "https://wiki.example.com/%E4%BD%A0",
    "https://wiki.example.com?page=1",
    "https://wiki.example.com#top",
    "https://caf\u00e9.example.com/",
    "https://10.0.0.1/a",
    "https://[::1]:8443/a",
    "https://my_wiki/a",
    "https://wiki.example.com/%zz",
    "https://wiki.example.com/a%2",
    "https://wiki.example.com/#%zz",
    "https://wiki.example.com:port/a",
    "https://a:b:80/",
    "https://[::1/a",
    "https://wiki example.com/",
    "https://wiki.example.com\\a",
    "https://wiki%41.example.com/",
    "https://wiki{1}.example.com/",
    "https://:443/a",
    "https://?page=1",
    "https:///a",
    "https:wiki.example.com",
    "https:/wiki.example.com",
    " https://wiki.example.com/",
    "//wiki.example.com/a",
    "https://@wiki.example.com/",
    "https://ann:@wiki.example.com/",
    "https://wiki.example.com/a\nb",
    "https://wiki.example.com/a\u007f",
    "https://wiki.example.com/a\u0085",
    "https://wiki.example.com/?a=\t",
    "https://wiki.example.com/#a\nb",
    "https://wiki.example.com/#\u0000",
    "https://wiki.example.com/a "
  ];
  var r = ctx.docs.upsertMany(links.map(function (link, i) {
    return { id: "d" + (100 + i), title: "T", body: "", url: link };
  }));
  var why = {};
  r.failed.forEach(function (f) {
    why[f.index] = f.error;
  });
  var kept = {};
  ctx.docs.listMine({ limit: 100 }).documents.forEach(function (d) {
    kept[d.id] = d.url;
  });
  return links.map(function (link, i) {
    var url = kept["d" + (100 + i)];
    return [link, why[i] || (url === link ? "kept as it is" : "kept as " + url)];
  });
}
