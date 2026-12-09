import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Ticket from "@/models/Ticket";
import { getUserFromCookie } from "@/lib/auth";
import crypto from "crypto";
import mongoose from "mongoose";

import { recordAuditLog } from "@/lib/audit";
import { HunchoRoleChecker } from "@/lib/helpers";
import { ROLES, ROLE_GROUPS } from "@/lib/roles";
import Event from "@/models/Event";
import { hasManagerAccessToTeams } from "@/services/teamService";

// Helper to validate ticket type against event
function validateTicketType(event: any, stand: string, price: number) {
    const ticketType = event.ticketTypes?.find((tt: any) => 
        tt.name === stand && tt.isActive !== false
    );
    
    if (!ticketType) {
        return { valid: false, error: `Invalid ticket type: "${stand}" not found for this event` };
    }
    
    if (ticketType.price !== Number(price)) {
        return { valid: false, error: `Price mismatch: expected ${ticketType.price}, got ${price}` };
    }
    
    return { valid: true, ticketType };
}

// Helper to check capacity
async function checkCapacity(eventId: string, ticketTypeName: string, requestedQuantity: number) {
    // Count existing tickets for this event and ticket type
    const existingCount = await Ticket.countDocuments({
        event: eventId,
        stand: ticketTypeName,
        isVoided: { $ne: true },
        $or: [
            { "payment.status": "success" },
            { accessSource: { $in: ["grant", "complimentary"] } },
            { "payment.reference": { $regex: "^ADMIN-GRANT-" } },
        ]
    });
    
    // Find the ticket type to get max capacity
    const event = await Event.findById(eventId).select("ticketTypes").lean() as any;
    const ticketType = event?.ticketTypes?.find((tt: any) => tt.name === ticketTypeName);
    const maxCapacity = ticketType?.max || 0;
    
    const available = maxCapacity - existingCount;
    
    if (available < requestedQuantity) {
        return { 
            ok: false, 
            available, 
            maxCapacity, 
            used: existingCount,
            error: `Insufficient capacity: ${requestedQuantity} requested, only ${available} available (max: ${maxCapacity}, used: ${existingCount})` 
        };
    }
    
    return { ok: true, available, maxCapacity, used: existingCount };
}

// Helper to check for duplicate grants (same user, event, stand within time window)
async function checkDuplicateGrant(userId: string, eventId: string, stand: string) {
    const recentCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours
    
    const recentGrants = await Ticket.find({
        createdBy: userId,
        event: eventId,
        stand: stand,
        createdAt: { $gte: recentCutoff },
        "payment.reference": { $regex: "^ADMIN-GRANT-" }
    }).select("_id createdAt").lean();
    
    if (recentGrants.length > 0) {
        return {
            isDuplicate: true,
            recentGrants: recentGrants.map(t => ({ id: t._id, createdAt: t.createdAt }))
        };
    }
    
    return { isDuplicate: false };
}

export async function POST(req: Request) {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        const canAccessResource = user && ROLE_GROUPS.CAN_CREATE_EVENT.includes(user.role as any);

        if (!canAccessResource) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { userId, eventId, stand, price, quantity, holderName, skipDuplicateCheck } = await req.json();

        if (!userId || !eventId || !quantity || price === undefined) {
            return NextResponse.json(
                { error: "Missing required fields: userId, eventId, quantity, price" },
                { status: 400 }
            );
        }

        // Fetch event for validation
        const event = await Event.findById(eventId).lean() as any;
        if (!event) {
            return NextResponse.json({ error: "Event not found" }, { status: 404 });
        }

        // Authorization check for all roles
        const isElevated = ROLE_GROUPS.ELEVATED.includes(user.role as any);
        const isOrganizer = event.createdBy?.toString() === user.id;
        let isManager = false;
        
        if (user.role === ROLES.TEAM_MANAGER) {
            isManager = await hasManagerAccessToTeams(user.id, [event.homeTeam?.toString(), event.awayTeam?.toString()]);
        }
        
        if (!isElevated && !isOrganizer && !isManager) {
            return NextResponse.json({ error: "Forbidden: You are not authorized for this event" }, { status: 403 });
        }

        const numQuantity = Number(quantity);
        if (isNaN(numQuantity) || numQuantity <= 0 || numQuantity > 100) {
            return NextResponse.json(
                { error: "Quantity must be between 1 and 100" },
                { status: 400 }
            );
        }

        const finalStand = stand || "Regular";
        const finalPrice = Number(price);

        // 1. Validate ticket type exists and price matches
        const ticketTypeValidation = validateTicketType(event, finalStand, finalPrice);
        if (!ticketTypeValidation.valid) {
            return NextResponse.json({ error: ticketTypeValidation.error }, { status: 400 });
        }

        // 2. Check capacity
        const capacityCheck = await checkCapacity(eventId, finalStand, numQuantity);
        if (!capacityCheck.ok) {
            return NextResponse.json({ 
                error: capacityCheck.error,
                details: {
                    available: capacityCheck.available,
                    maxCapacity: capacityCheck.maxCapacity,
                    used: capacityCheck.used,
                    requested: numQuantity
                }
            }, { status: 400 });
        }

        // 3. Check for duplicate grants (unless explicitly skipped)
        if (!skipDuplicateCheck) {
            const duplicateCheck = await checkDuplicateGrant(userId, eventId, finalStand);
            if (duplicateCheck.isDuplicate) {
                return NextResponse.json({ 
                    error: "Potential duplicate grant detected",
                    details: {
                        message: "This user already received tickets for this event and ticket type within the last 24 hours",
                        recentGrants: duplicateCheck.recentGrants,
                        suggestion: "Set skipDuplicateCheck=true to proceed anyway"
                    }
                }, { status: 409 });
            }
        }

        const batchId = crypto.randomUUID();
        const _createdTickets = [];

        for (let i = 0; i < numQuantity; i++) {
            const ticketId = new mongoose.Types.ObjectId();
            const checkInToken = crypto.randomBytes(16).toString("hex");
            const uniqueSuffix = crypto.randomBytes(4).toString("hex").toUpperCase();

            _createdTickets.push({
                _id: ticketId,
                checkInToken,
                event: eventId,
                createdBy: userId,
                stand: finalStand,
                price: finalPrice,
                ticketNumber: `${eventId.toString().slice(-4)}-${Date.now().toString().slice(-6)}-${uniqueSuffix}`,
                payment: {
                    status: "not_required",
                    reference: `ADMIN-GRANT-${batchId}`,
                    authorizationUrl: "N/A"
                },
                accessSource: "grant",
                generatedBy: "admin-grant",
                holderName: holderName || "Guest",
                batchId,
                isInside: false,
                isPrinted: false,
            });
        }

        await Ticket.insertMany(_createdTickets);

        // Invalidate Redis cache for recipient
        try {
            const { redis } = await import("@/lib/redis");
            const recipientIdStr = userId.toString();
            const eventIdStr = eventId.toString();
            await Promise.all([
                redis.del(`user_event_tickets:${recipientIdStr}:${eventIdStr}`),
                redis.del(`TICKETS_${recipientIdStr}`)
            ]);
        } catch (cacheErr) {
            console.error("[Grant Tickets] Redis cache deletion error:", cacheErr);
        }

        // Record Audit Log
        await recordAuditLog({
            adminId: user!.id,
            action: "GRANT_TICKETS",
            targetType: "TICKET_BATCH",
            targetId: batchId,
            details: {
                recipientUserId: userId,
                eventId,
                quantity: numQuantity,
                stand: finalStand,
                price: finalPrice,
                totalPrice: numQuantity * finalPrice,
                ticketTypeId: ticketTypeValidation.ticketType?._id,
                capacityCheck: {
                    available: capacityCheck.available,
                    maxCapacity: capacityCheck.maxCapacity
                }
            }
        });

        return NextResponse.json({
            success: true,
            message: `Successfully granted ${numQuantity} ticket(s)`,
            tickets: _createdTickets,
            batchId,
            capacityInfo: {
                remaining: capacityCheck.available - numQuantity,
                maxCapacity: capacityCheck.maxCapacity,
                used: capacityCheck.used + numQuantity
            }
        }, { status: 201 });

    } catch (error: any) {
        console.error("Admin ticket grant error:", error);
        return NextResponse.json(
            { error: "Failed to grant tickets: " + error.message },
            { status: 500 }
        );
    }
}
