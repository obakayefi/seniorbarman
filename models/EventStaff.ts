import mongoose, { Schema, models, model, Model, Types } from "mongoose";
import { EVENT_PERSONNEL_PERMISSIONS, EVENT_PERSONNEL_ROLES, getDefaultEventPersonnelPermissions } from "@/lib/eventPersonnelPermissions";

interface IEventStaff {
    user: Types.ObjectId;
    event: Types.ObjectId;
    role: "bouncer" | "staff" | "supervisor";
    permissions: string[];
    assignedBy: Types.ObjectId;
    assignedAt: Date;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

interface IEventStaffMethods {
}

interface IEventStaffStatics {
    getDefaultPermissions(role: string): string[];
    userHasPermission(userId: string, eventId: string, permission: string): Promise<boolean>;
    invalidatePermissionCache(userId: string, eventId: string): Promise<void>;
    getEventStaff(eventId: string): Promise<any[]>;
    getUserAssignments(userId: string): Promise<any[]>;
}

type EventStaffModel = Model<IEventStaff, {}, IEventStaffMethods> & IEventStaffStatics;

const EventStaffSchema = new Schema<IEventStaff, EventStaffModel, IEventStaffMethods>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        event: {
            type: Schema.Types.ObjectId,
            ref: "Event",
            required: true,
        },
        role: {
            type: String,
            enum: EVENT_PERSONNEL_ROLES,
            required: true,
        },
        permissions: [
            {
                type: String,
                enum: EVENT_PERSONNEL_PERMISSIONS.map((permission) => permission.value),
            },
        ],
        assignedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        assignedAt: {
            type: Date,
            default: Date.now,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Compound indexes for efficient queries
EventStaffSchema.index({ user: 1, event: 1 }, { unique: true });
EventStaffSchema.index({ event: 1, role: 1, isActive: 1 });
EventStaffSchema.index({ user: 1, isActive: 1 });

// Virtual for populating user details
EventStaffSchema.virtual("userDetails", {
    ref: "User",
    localField: "user",
    foreignField: "_id",
    justOne: true,
});

// Virtual for populating event details
EventStaffSchema.virtual("eventDetails", {
    ref: "Event",
    localField: "event",
    foreignField: "_id",
    justOne: true,
});

// Static method to get default permissions for a role
EventStaffSchema.statics.getDefaultPermissions = function (role: string) {
    return getDefaultEventPersonnelPermissions(role);
};

// Static method to check if user has permission for event (with Redis caching)
EventStaffSchema.statics.userHasPermission = async function (
    this: EventStaffModel,
    userId: string,
    eventId: string,
    permission: string
) {
    // Check Redis cache first
    const cacheKey = `eventstaff:permission:${userId}:${eventId}:${permission}`;

    try {
        const cached = await import('@/lib/redis').then(m => m.redis.get(cacheKey));
        if (cached !== null) {
            return cached as boolean;
        }
    } catch (cacheErr) {
        // Cache miss or error - fall through to DB
    }

    const assignment = await this.findOne({
        user: userId,
        event: eventId,
        isActive: true,
        permissions: permission,
    });
    const hasPermission = !!assignment;

    // Cache the result for 5 minutes
    try {
        await import('@/lib/redis').then(m => m.redis.setex(cacheKey, 300, hasPermission));
    } catch (cacheErr) {
        // Non-fatal cache write failure
    }

    return hasPermission;
};

// Static method to invalidate permission cache
EventStaffSchema.statics.invalidatePermissionCache = async function (userId: string, eventId: string) {
    const pattern = `eventstaff:permission:${userId}:${eventId}:*`;
    try {
        const keys = await import('@/lib/redis').then(m => m.redis.keys(pattern));
        if (keys.length > 0) {
            await import('@/lib/redis').then(m => m.redis.del(...keys));
        }
    } catch (err) {
        // Non-fatal
    }
};

// Static method to get all staff for an event
EventStaffSchema.statics.getEventStaff = async function (this: EventStaffModel, eventId: string) {
    return this.find({ event: eventId, isActive: true })
        .populate("user", "firstName lastName email role")
        .populate("assignedBy", "firstName lastName email")
        .sort({ role: 1, assignedAt: -1 });
};

// Static method to get all events a user is assigned to
// Note: We don't nested populate homeTeam/awayTeam here because Event model uses Mixed type
// which doesn't support nested populate reliably. Instead, populateTeamsForEvents handles it.
EventStaffSchema.statics.getUserAssignments = async function (this: EventStaffModel, userId: string) {
    return this.find({ user: userId, isActive: true })
        .populate({
            path: "event",
            select: "_id title date venue type isEnded isArchived homeTeam awayTeam"
        })
        .populate("assignedBy", "firstName lastName email")
        .sort({ assignedAt: -1 });
};

const existingEventStaffModel = models.EventStaff as EventStaffModel | undefined;
const existingRoleValues = (existingEventStaffModel?.schema.path("role") as any)?.enumValues || [];
const existingPermissionPath = existingEventStaffModel?.schema.path("permissions") as any;
const existingPermissionValues = existingPermissionPath?.caster?.enumValues || [];
const hasStalePersonnelEnums = Boolean(existingEventStaffModel) && (
    EVENT_PERSONNEL_ROLES.some((role) => !existingRoleValues.includes(role))
    || EVENT_PERSONNEL_PERMISSIONS.some((permission) => !existingPermissionValues.includes(permission.value))
);

// Next.js development hot reload can retain the previously compiled Mongoose
// model, so schema enum changes would otherwise keep rejecting valid presets.
if (hasStalePersonnelEnums) {
    mongoose.deleteModel("EventStaff");
}

const EventStaff =
    (models.EventStaff as EventStaffModel) ||
    model<IEventStaff, EventStaffModel, IEventStaffMethods>("EventStaff", EventStaffSchema);

export type { IEventStaff, IEventStaffMethods, IEventStaffStatics, EventStaffModel };

export default EventStaff;
