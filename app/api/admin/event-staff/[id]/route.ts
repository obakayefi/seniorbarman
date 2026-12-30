import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import EventStaff, { IEventStaff } from "@/models/EventStaff";
import { getUserFromCookie } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import Event from "@/models/Event";
import { canManageEventPersonnel } from "@/lib/scannerAccess";
import { EVENT_PERSONNEL_ROLES, isEventPersonnelPermission } from "@/lib/eventPersonnelPermissions";

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;
        const { role, permissions, isActive } = await req.json();

        const assignment = await EventStaff.findById(id);
        if (!assignment) {
            return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
        }
        const event = await Event.findById(assignment.event).lean() as any;
        if (!event || !await canManageEventPersonnel(user!, event)) {
            return NextResponse.json({ error: "Forbidden: You cannot manage personnel for this event" }, { status: 403 });
        }
        // Update role if provided
        if (role) {
            if (!EVENT_PERSONNEL_ROLES.includes(role as any)) {
                return NextResponse.json(
                    { error: `Invalid role. Must be one of: ${EVENT_PERSONNEL_ROLES.join(", ")}` },
                    { status: 400 }
                );
            }
            assignment.role = role;
        }

        // Update permissions if provided
        if (role && !permissions) {
            assignment.permissions = EventStaff.getDefaultPermissions(assignment.role);
        } else if (permissions && Array.isArray(permissions)) {
            assignment.permissions = permissions.filter((permission: string) => isEventPersonnelPermission(permission));
            if (assignment.permissions.length === 0) {
                return NextResponse.json({ error: "Select at least one valid permission" }, { status: 400 });
            }
        }

        // Update isActive if provided
        if (typeof isActive === "boolean") {
            assignment.isActive = isActive;
        }

        await assignment.save();
        await EventStaff.invalidatePermissionCache(assignment.user.toString(), assignment.event.toString());

        const populatedAssignment = await EventStaff.findById(assignment._id)
            .populate("user", "firstName lastName email role")
            .populate("event", "title date venue type")
            .populate("assignedBy", "firstName lastName email");

        await recordAuditLog({
            adminId: user!.id,
            action: "UPDATE_EVENT_STAFF",
            targetType: "EVENT_STAFF",
            targetId: assignment._id.toString(),
            details: { role, permissions, isActive },
        });

        return NextResponse.json({
            success: true,
            message: "Assignment updated successfully",
            assignment: populatedAssignment,
        });
    } catch (error: any) {
        console.error("Error updating event staff:", error);
        return NextResponse.json(
            { error: "Failed to update assignment: " + error.message },
            { status: 500 }
        );
    }
}

export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;

        const assignment = await EventStaff.findById(id);
        if (!assignment) {
            return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
        }
        const event = await Event.findById(assignment.event).lean() as any;
        if (!event || !await canManageEventPersonnel(user!, event)) {
            return NextResponse.json({ error: "Forbidden: You cannot manage personnel for this event" }, { status: 403 });
        }

        // Soft delete - just mark as inactive
        assignment.isActive = false;
        await assignment.save();
        await EventStaff.invalidatePermissionCache(assignment.user.toString(), assignment.event.toString());

        await recordAuditLog({
            adminId: user!.id,
            action: "REMOVE_EVENT_STAFF",
            targetType: "EVENT_STAFF",
            targetId: assignment._id.toString(),
            details: { userId: assignment.user.toString(), eventId: assignment.event.toString() },
        });

        return NextResponse.json({
            success: true,
            message: "Staff assignment removed",
        });
    } catch (error: any) {
        console.error("Error removing event staff:", error);
        return NextResponse.json(
            { error: "Failed to remove assignment: " + error.message },
            { status: 500 }
        );
    }
}
