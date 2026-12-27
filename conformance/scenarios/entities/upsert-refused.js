// Entities Shoehorn refuses, and why.
function scenario() {
  function attempt(change) {
    var entity = { serviceId: "conformance:x", name: "X", type: "service" };
    Object.keys(change).forEach(function (key) {
      entity[key] = change[key];
    });
    try {
      ctx.entities.upsert(entity);
      return "written";
    } catch (e) {
      return failure(e);
    }
  }
  function upsertOf(value, pass) {
    try {
      if (pass) {
        ctx.entities.upsert(value);
      } else {
        ctx.entities.upsert();
      }
      return "written";
    } catch (e) {
      return failure(e);
    }
  }
  function many(n, make) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push(make(i));
    }
    return list;
  }
  return {
    idWithoutTheSlug: attempt({ serviceId: "item-1" }),
    idOfAnotherAddon: attempt({ serviceId: "jira-sync:item-1" }),
    idWithOnlyTheSlug: attempt({ serviceId: "conformance:" }),
    idInUpperCase: attempt({ serviceId: "conformance:Item-1" }),
    idWithASpace: attempt({ serviceId: "conformance:item 1" }),
    idWithAnUnderscore: attempt({ serviceId: "conformance:item_1" }),
    idTooLong: attempt({ serviceId: "conformance:" + "a".repeat(189) }),
    noId: attempt({ serviceId: "" }),
    noName: attempt({ name: "" }),
    nameTooLong: attempt({ name: "n".repeat(256) }),
    noType: attempt({ type: "" }),
    team: attempt({ type: "team" }),
    teamInCapitals: attempt({ type: "Team" }),
    kubernetesKind: attempt({ type: "deployment" }),
    descriptionTooLong: attempt({ description: "d".repeat(4097) }),
    tierTooLong: attempt({ tier: "t".repeat(51) }),
    lifecycleTooLong: attempt({ lifecycle: "l".repeat(51) }),
    ownerTooLong: attempt({ owner: "o".repeat(256) }),
    tooManyTags: attempt({ tags: many(51, function (i) { return "tag-" + i; }) }),
    tagWithAComma: attempt({ tags: ["a,b"] }),
    emptyTag: attempt({ tags: ["ok", "  "] }),
    tooManyLinks: attempt({ links: many(21, function () { return { name: "L", url: "https://example.com" }; }) }),
    linkThatIsNotHttp: attempt({ links: [{ name: "FTP", url: "ftp://example.com/file" }] }),
    nulInTheName: attempt({ name: "a\u0000b" }),
    nothing: upsertOf(undefined, false),
    nullEntity: upsertOf(null, true)
  };
}
