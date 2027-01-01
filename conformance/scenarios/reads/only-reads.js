// While handleRead answers, everything that writes is refused, and only GET goes out. A call that is
// wrong in itself says so first.
function scenario(read) {
  function attempt(fn) {
    try {
      var r = fn();
      return r === undefined ? "nothing" : r;
    } catch (e) {
      return "threw: " + failure(e);
    }
  }
  var entity = { serviceId: "conformance:x", name: "X", type: "service" };
  var nameless = { serviceId: "conformance:y", name: "", type: "service" };
  var page = { id: "1", title: "One", body: "text", url: "https://wiki.example.com/1" };
  var untitled = { id: "2", title: "", body: "text", url: "https://wiki.example.com/2" };
  return {
    entities: {
      get: attempt(function () { return ctx.entities.get("payments-api").entity.name; }),
      list: attempt(function () { return ctx.entities.list().total; }),
      listMine: attempt(function () { return ctx.entities.listMine().entities.length; }),
      upsert: attempt(function () { return ctx.entities.upsert(entity); }),
      upsertWrong: attempt(function () { return ctx.entities.upsert(nameless); }),
      upsertMany: attempt(function () { return ctx.entities.upsertMany([nameless, entity]); }),
      upsertManyAllWrong: attempt(function () { return ctx.entities.upsertMany([nameless]); }),
      upsertManyNone: attempt(function () { return ctx.entities.upsertMany([]); }),
      remove: attempt(function () { return ctx.entities.delete("conformance:x"); }),
      removeWithoutId: attempt(function () { return ctx.entities.delete(""); })
    },
    docs: {
      listMine: attempt(function () { return ctx.docs.listMine().documents.length; }),
      upsertMany: attempt(function () { return ctx.docs.upsertMany([untitled, page]); }),
      upsertManyAllWrong: attempt(function () { return ctx.docs.upsertMany([untitled]); }),
      upsertManyNone: attempt(function () { return ctx.docs.upsertMany([]); }),
      remove: attempt(function () { return ctx.docs.delete("1"); }),
      removeWithoutId: attempt(function () { return ctx.docs.delete(""); })
    },
    state: {
      get: attempt(function () { return ctx.state.get("cursor"); }),
      set: attempt(function () { return ctx.state.set("cursor", 1); }),
      setNothing: attempt(function () { return ctx.state.set("cursor", undefined); }),
      update: attempt(function () { return ctx.state.update("cursor", function () { return 2; }); }),
      updateNothing: attempt(function () { return ctx.state.update("cursor", function () {}); }),
      remove: attempt(function () { return ctx.state.delete("cursor"); }),
      removeWithoutKey: attempt(function () { return ctx.state.delete(""); }),
      after: attempt(function () { return ctx.state.get("cursor"); })
    },
    secrets: {
      get: attempt(function () { return ctx.secrets.get("api_token"); }),
      list: attempt(function () { return ctx.secrets.list(); })
    },
    http: {
      get: attempt(function () { return ctx.http.request("get", "https://api.example.com/text").body; }),
      post: attempt(function () { return ctx.http.request("post", "https://api.example.com/items", { body: "{}" }); }),
      postWrong: attempt(function () { return ctx.http.request("POST", "https://api.example.com/items", { body: {} }); }),
      postElsewhere: attempt(function () { return ctx.http.request("POST", "https://nowhere.example.org/"); }),
      trace: attempt(function () { return ctx.http.request("TRACE", "https://api.example.com/items"); })
    }
  };
}
