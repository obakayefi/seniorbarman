import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import EventStaff, { IEventStaff } from "@/models/EventStaff";
import { Types } from "mongoose";
import User from "@/models/User";
import Event from "@/models/Event";
import { getUserFromCookie } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { canManageEventPersonnel } from "@/lib/scannerAccess";
import { EVENT_PERSONNEL_ROLES, isEventPersonnelPermission } from "@/lib/eventPersonnelPermissions";

export async function GET(req: Request) {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const eventId = searchParams.get("eventId");
        const userId = searchParams.get("userId");
        const role = searchParams.get("role");

        if (!eventId) {
            return NextResponse.json({ error: "eventId is required" }, { status: 400 });
        }
        const event = await Event.findById(eventId).lean() as any;
        if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
        if (!await canManageEventPersonnel(user!, event)) {
            return NextResponse.json({ error: "Forbidden: You cannot manage personnel for this event" }, { status: 403 });
        }

        const query: any = { event: eventId, isActive: true };
        if (userId) query.user = userId;
        if (role) query.role = role;

        const staff = await EventStaff.find(query)
            .populate("user", "firstName lastName email role")
            .populate("event", "title date venue type")
            .populate("assignedBy", "firstName lastName email")
            .sort({ assignedAt: -1 });

        return NextResponse.json({ success: true, staff });
    } catch (error: any) {
        console.error("Error fetching event staff:", error);
        return NextResponse.json(
            { error: "Failed to fetch event staff: " + error.message },
            { status: 500 }
        );
    }
}

export async function POST(req: Request) {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { userId, eventId, role, permissions } = await req.json();

        if (!userId || !eventId || !role) {
            return NextResponse.json(
                { error: "Missing required fields: userId, eventId, role" },
                { status: 400 }
            );
        }

        if (!EVENT_PERSONNEL_ROLES.includes(role as any)) {
            return NextResponse.json(
                { error: `Invalid role. Must be one of: ${EVENT_PERSONNEL_ROLES.join(", ")}` },
                { status: 400 }
            );
        }

        // Verify user exists
        const targetUser = await User.findById(userId);
        if (!targetUser) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        // Verify event exists
        const event = await Event.findById(eventId);
        if (!event) {
            return NextResponse.json({ error: "Event not found" }, { status: 404 });
        }
        if (!await canManageEventPersonnel(user!, event)) {
            return NextResponse.json({ error: "Forbidden: You cannot manage personnel for this event" }, { status: 403 });
        }

        const requestedPermissions = Array.isArray(permissions) ? permissions : EventStaff.getDefaultPermissions(role);
        const finalPermissions = requestedPermissions.filter((permission: string) =>
            isEventPersonnelPermission(permission)
        );
        if (finalPermissions.length === 0) {
            return NextResponse.json({ error: "Select at least one valid permission for this role" }, { status: 400 });
        }

        // A person can have one assignment per event; permissions can span presets.
        const existingAssignment = await EventStaff.findOne({ user: userId, event: eventId });
        if (existingAssignment) {
            if (existingAssignment.isActive) {
                return NextResponse.json(
                    { error: "This person is already assigned to the event. Edit their assignment to change role or permissions." },
                    { status: 409 }
                );
            } else {
                // Reactivate existing assignment
                existingAssignment.isActive = true;
                existingAssignment.role = role;
                existingAssignment.assignedBy = user!.id as unknown as Types.ObjectId;
                existingAssignment.assignedAt = new Date();
                existingAssignment.permissions = finalPermissions;
                await existingAssignment.save();
                await EventStaff.invalidatePermissionCache(userId, eventId);

                await recordAuditLog({
                    adminId: user!.id,
                    action: "REACTIVATE_EVENT_STAFF",
                    targetType: "EVENT_STAFF",
                    targetId: existingAssignment._id.toString(),
                    details: { userId, eventId, role },
                });

                return NextResponse.json({
                    success: true,
                    message: "Staff assignment reactivated",
                    assignment: existingAssignment,
                });
            }
        }

        // Use default permissions if not provided
        const assignment = await EventStaff.create({
            user: userId,
            event: eventId,
            role,
            permissions: finalPermissions,
            assignedBy: user!.id,
        });
        await EventStaff.invalidatePermissionCache(userId, eventId);

        const populatedAssignment = await EventStaff.findById(assignment._id)
            .populate("user", "firstName lastName email role")
            .populate("event", "title date venue type")
            .populate("assignedBy", "firstName lastName email");

        await recordAuditLog({
            adminId: user!.id,
            action: "ASSIGN_EVENT_STAFF",
            targetType: "EVENT_STAFF",
            targetId: assignment._id.toString(),
            details: { userId, eventId, role, permissions: finalPermissions },
        });

        return NextResponse.json({
            success: true,
            message: "Staff assigned successfully",
            assignment: populatedAssignment,
        }, { status: 201 });
    } catch (error: any) {
        console.error("Error assigning event staff:", error);
        if (error?.code === 11000) {
            return NextResponse.json({ error: "This person is already assigned to the event. Edit their existing assignment." }, { status: 409 });
        }
        return NextResponse.json(
            { error: "Failed to assign staff: " + error.message },
            { status: 500 }
        );
    }
}
