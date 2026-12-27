// The first write creates, the same write again changes nothing, and a new value updates.
function scenario() {
  var item = { serviceId: "conformance:item-1", name: "Item one", type: "service" };
  var created = ctx.entities.upsert(item);
  var again = ctx.entities.upsert(item);
  var updated = ctx.entities.upsert({ serviceId: item.serviceId, name: "Item 1", type: "service" });
  return {
    statuses: [created.status, again.status, updated.status],
    keysOfTheAnswer: Object.keys(created).sort(),
    keysOfTheEntity: Object.keys(created.entity).sort(),
    created: [created.entity.serviceId, created.entity.name, created.entity.type],
    updatedName: updated.entity.name,
    timestampsAreText: [typeof created.entity.createdAt, typeof created.entity.updatedAt],
    timestampsAreUtcDates: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(created.entity.createdAt),
    createdAtStays: updated.entity.createdAt === created.entity.createdAt,
    unchangedAnswersTheStoredEntity: again.entity.updatedAt === created.entity.updatedAt
  };
}
