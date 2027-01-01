// upsertMany says what it did with each document. One it refuses doesn't stop the others.
function scenario() {
  function page(id, body) {
    return { id: id, title: "Page " + id, body: body, url: "https://wiki.example.com/pages/" + id };
  }
  var first = ctx.docs.upsertMany([page("1", "# One"), page("2", "# Two")]);
  var again = ctx.docs.upsertMany([page("1", "# One"), page("2", "# Two, changed"), page("3", "")]);
  var noTitle = page("5", "text");
  noTitle.title = "  ";
  var mixed = ctx.docs.upsertMany([
    noTitle,
    page("4", "# Four"),
    page("4", "# Four again"),
    { id: "6", title: "No page", body: "text" },
    page("1", "# One")
  ]);
  return {
    keys: Object.keys(first).sort(),
    first: first,
    again: again,
    mixed: mixed,
    there: ctx.docs.listMine().documents.map(function (d) { return d.id; })
  };
}
