import mongoose from "mongoose";
import crypto from "crypto";
import Ticket from "@/models/Ticket";
import Event from "@/models/Event";
import { connectDB } from "@/lib/mongodb";

export interface TicketBatchInput {
    stand?: string;
    name?: string;
    quantity: number;
    price?: number;
    isCombo?: boolean;
    comboSize?: number;
}

export interface GenerateTicketsParams {
    eventId: string;
    userId: string;
    batches: TicketBatchInput[];
    paymentReference?: string;
    isPaid?: boolean;
    generatedBy?: 'wizard' | 'online-sale' | 'third-party' | 'store-sale' | 'gate-sale';
    holderName?: string;
    batchId?: string;
}

export interface GenerateTicketsResult {
    success: boolean;
    tickets: any[];
    batchId: string;
    totalGenerated: number;
}

/**
 * Centralized, reusable ticket generation service method.
 * Handles ticket document creation, unique token generation, combo expansion, and DB insertion.
 * Authoritatively hydrates combo metadata from the Event document so client-side payload discrepancies
 * never lead to under-generated combo passes.
 */
export async function generateTickets(params: GenerateTicketsParams): Promise<GenerateTicketsResult> {
    await connectDB();

    const {
        eventId,
        userId,
        batches,
        paymentReference,
        isPaid = true,
        generatedBy = 'online-sale',
        holderName = 'Guest',
        batchId: inputBatchId
    } = params;

    if (!eventId || !userId || !batches || !Array.isArray(batches) || batches.length === 0) {
        throw new Error("Missing required parameters for ticket generation");
    }

    // Authoritative lookup: fetch the Event definition to get official ticketTypes & combo settings
    const eventDoc = await Event.findById(eventId).lean() as any;

    const batchId = inputBatchId || paymentReference || crypto.randomUUID();
    const lockKey = `lock:ticket:${batchId}`;
    let lockAcquired = false;

    try {
        const { redis } = await import("@/lib/redis");
        const acquired = await redis.set(lockKey, "1", { nx: true, ex: 30 });
        lockAcquired = acquired === "OK";
        if (!lockAcquired && paymentReference) {
            // Another worker is currently generating this batch; wait briefly and return existing tickets
            await new Promise((r) => setTimeout(r, 800));
            const existing = await Ticket.find({ batchId }).populate("event");
            if (existing.length > 0) {
                return {
                    success: true,
                    tickets: existing,
                    batchId,
                    totalGenerated: existing.length,
                };
            }
        }
    } catch (lockErr) {
        console.error("[generateTickets] Redis lock error (continuing):", lockErr);
    }

    try {
        const existingBatchTickets = paymentReference
            ? await Ticket.find({ batchId }).select("ticketNumber").lean()
            : [];
        const existingTicketNumbers = new Set(existingBatchTickets.map((t: any) => t.ticketNumber));
        const createdTicketsPayload: any[] = [];
        let totalGenerated = existingTicketNumbers.size;
        let ticketOrdinal = 0;

        const eventIdStr = eventId.toString();
        const paymentRef = paymentReference || '';
        const referenceIndicatesNoCharge = /^(FREE-|TICKET_WIZARD-|ONLINE-GEN-|GEN-)/i.test(paymentRef);
        const accessSource = /^ADMIN-GRANT-/i.test(paymentRef)
            ? 'grant'
            : referenceIndicatesNoCharge
                ? 'complimentary'
                : 'purchase';

        for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
            const batch = batches[batchIdx];
            const quantity = Number(batch.quantity || 0);
            if (quantity <= 0) continue;

            const standName = batch.stand || batch.name || "Regular";
            const ticketPrice = Number(batch.price) || 0;

            // Match against official event ticket types for authoritative combo validation
            const matchedEventTicket = eventDoc?.ticketTypes?.find(
                (t: any) => t.name?.trim().toLowerCase() === standName.trim().toLowerCase()
            );

            const isComboDeclared = Boolean(batch.isCombo ?? matchedEventTicket?.isCombo);
            const rawComboSize = Number(batch.comboSize ?? matchedEventTicket?.comboSize ?? 1);

            // Strict Rule: A combo pass MUST have isCombo: true AND comboSize >= 2
            const isCombo = isComboDeclared && rawComboSize >= 2;
            const comboSize = isCombo ? Math.min(15, rawComboSize) : 1;

            // Outer loop: each purchased unit (single ticket or combo pack)
            for (let q = 0; q < quantity; q++) {
                const comboGroupId = isCombo
                    ? (paymentReference
                        ? crypto.createHash("sha256").update(`${batchId}:combo:${batchIdx}:${q}`).digest("hex").slice(0, 32)
                        : crypto.randomUUID())
                    : undefined;

                // Inner loop: generate each ticket in the unit (1 for single, comboSize for combo)
                for (let c = 0; c < comboSize; c++) {
                    const ordinal = ticketOrdinal++;
                    const uniqueSuffix = paymentReference
                        ? crypto.createHash("sha256").update(`${batchId}:${ordinal}`).digest("hex").slice(0, 12).toUpperCase()
                        : crypto.randomBytes(6).toString("hex").toUpperCase();

                    const ticketNumber = paymentReference
                        ? `${eventIdStr.slice(-4)}-${uniqueSuffix}`
                        : `${eventIdStr.slice(-4)}-${batchId.replace(/-/g, '').slice(-6).toUpperCase()}-${uniqueSuffix}`;

                    if (existingTicketNumbers.has(ticketNumber)) continue;

                    const ticketId = new mongoose.Types.ObjectId();
                    const checkInToken = paymentReference
                        ? crypto.createHmac("sha256", process.env.JWT_SECRET || "ticket-secret")
                            .update(`${batchId}:token:${ordinal}`)
                            .digest("hex")
                            .slice(0, 32)
                        : crypto.randomBytes(16).toString('hex');

                    createdTicketsPayload.push({
                        _id: ticketId,
                        checkInToken,
                        event: eventId,
                        createdBy: userId,
                        ticketType: {
                            name: standName,
                            price: ticketPrice
                        },
                        stand: standName,
                        price: ticketPrice,
                        ticketNumber,
                        payment: {
                            status: isPaid ? (accessSource === 'complimentary' ? 'not_required' : 'success') : 'pending',
                            reference: paymentReference || `GEN-${batchId}`,
                            authorizationUrl: 'N/A'
                        },
                        accessSource,
                        holderName: holderName || "Guest",
                        batchId,
                        isCombo,
                        ...(comboGroupId ? { comboGroupId } : {}),
                        isInside: false,
                        isPrinted: false,
                        generatedBy
                    });

                    totalGenerated++;
                }
            }
        }

        if (createdTicketsPayload.length === 0) {
            const tickets = paymentReference
                ? await Ticket.find({ batchId }).populate("event")
                : [];
            return {
                success: true,
                tickets,
                batchId,
                totalGenerated: tickets.length
            };
        }

        let savedTickets: any[] = [];
        const retryDelays = [200, 500, 1500];
        for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
            try {
                savedTickets = await Ticket.insertMany(createdTicketsPayload, { ordered: false });
                break;
            } catch (err: any) {
                // Ignore E11000 duplicate key errors from concurrent/retried inserts
                if (err?.code === 11000 || err?.name === "MongoBulkWriteError") {
                    savedTickets = err?.insertedDocs || [];
                    break;
                }
                if (attempt < retryDelays.length) {
                    await new Promise((r) => setTimeout(r, retryDelays[attempt]));
                    continue;
                }
                throw err;
            }
        }

        // Invalidate Redis cache for user and event so new tickets and QR codes are instantly visible
        try {
            const { redis } = await import("@/lib/redis");
            const userIdStr = userId.toString();
            await Promise.all([
                redis.del(`user_event_tickets:${userIdStr}:${eventIdStr}`),
                redis.del(`TICKETS_${userIdStr}`)
            ]);
        } catch (cacheErr) {
            console.error("[generateTickets] Redis cache invalidation error:", cacheErr);
        }

        // Populate event details so response has rich data
        const populatedTickets = paymentReference
            ? await Ticket.find({ batchId }).populate("event")
            : await Ticket.find({ _id: { $in: savedTickets.map((t: any) => t._id) } }).populate("event");

        return {
            success: true,
            tickets: populatedTickets,
            batchId,
            totalGenerated: populatedTickets.length || totalGenerated
        };
    } finally {
        if (lockAcquired) {
            try {
                const { redis } = await import("@/lib/redis");
                await redis.del(lockKey);
            } catch {
                // Ignore lock cleanup errors
            }
        }
    }
}
