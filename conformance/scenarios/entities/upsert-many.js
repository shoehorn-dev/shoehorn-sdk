// A batch writes what it can and lists the rest, in the order they were passed.
function scenario() {
  ctx.entities.upsert({ serviceId: "conformance:b", name: "B", type: "service" });
  ctx.entities.upsert({ serviceId: "conformance:c", name: "C", type: "service" });
  var result = ctx.entities.upsertMany([
    { serviceId: "conformance:a", name: "A", type: "service" },
    { serviceId: "conformance:b", name: "B", type: "service" },
    { serviceId: "conformance:c", name: "C changed", type: "service" },
    { serviceId: "conformance:a", name: "A again", type: "service" },
    { serviceId: "elsewhere:d", name: "D", type: "service" },
    { serviceId: "conformance:e", name: "", type: "service" },
    { name: "No id", type: "service" },
    null,
    { serviceId: "conformance:f", name: "F", type: "team" }
  ]);
  var namesAfter = ["a", "b", "c"].map(function (key) {
    return ctx.entities.get("conformance:" + key).entity.name;
  });
  return { result: result, namesAfter: namesAfter };
}
