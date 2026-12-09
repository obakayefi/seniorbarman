import mongoose from "mongoose";

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("Set MONGODB_URI before running this migration.");

const dbName = process.env.NEXT_PUBLIC_ENV === "staging" || process.env.VERCEL_ENV === "preview"
    ? "event-booking-db-staging"
    : "event-booking-db";

await mongoose.connect(uri, { dbName });
const StaffModel = mongoose.model("EventStaff", new mongoose.Schema({}, { strict: false }));
const collection = StaffModel.collection;

// Historically scan_tickets also enabled check-in/out. Preserve that access for
// every legacy assignment, including users who do not have a duplicate row.
const legacyScanAssignments = await collection.updateMany(
    { $and: [{ permissions: "scan_tickets" }, { permissions: { $nin: ["validate_tickets"] } }] },
    { $addToSet: { permissions: "validate_tickets" } },
);

const groups = await collection.aggregate([
    { $sort: { createdAt: 1 } },
    { $group: { _id: { user: "$user", event: "$event" }, records: { $push: "$$ROOT" } } },
    { $match: { "records.1": { $exists: true } } },
]).toArray();

let merged = 0;
for (const group of groups) {
    const [canonical, ...duplicates] = group.records;
    const roles = new Set(group.records.map((record) => record.role));
    const permissions = new Set(group.records.flatMap((record) => record.permissions || []));

    // Historically scan_tickets also enabled check-in/out. Preserve that access after splitting modes.
    if (permissions.has("scan_tickets")) permissions.add("validate_tickets");

    const role = roles.has("supervisor") || (roles.has("bouncer") && roles.has("staff"))
        ? "supervisor"
        : roles.has("staff") ? "staff" : "bouncer";
    const isActive = group.records.some((record) => record.isActive !== false);

    await collection.updateOne(
        { _id: canonical._id },
        { $set: { role, permissions: [...permissions], isActive } },
    );
    await collection.deleteMany({ _id: { $in: duplicates.map((record) => record._id) } });
    merged += 1;
}

const indexes = await collection.indexes();
for (const index of indexes) {
    const key = index.key || {};
    if (index.unique && key.user === 1 && key.event === 1 && key.role === 1) {
        await collection.dropIndex(index.name);
    }
}
await collection.createIndex({ user: 1, event: 1 }, { unique: true, name: "user_1_event_1" });

console.log(`Preserved validation access for ${legacyScanAssignments.modifiedCount} legacy assignment(s) and merged ${merged} duplicate personnel assignment group(s); event assignments are now unique per user.`);
await mongoose.disconnect();
