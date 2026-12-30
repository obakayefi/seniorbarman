import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import TicketOrder from "@/models/TicketOrder";
import User from "@/models/User";
import { generateTickets, TicketBatchInput } from "@/services/ticketService";

export const dynamic = "force-dynamic";

function normalizeBatches(ticketsData: any): TicketBatchInput[] {
    if (Array.isArray(ticketsData)) {
        return ticketsData
            .map((item: any) => ({
                stand: item.name || item.stand || item.type || "Regular",
                quantity: Number(item.quantity ?? item.qty ?? 1),
                price: Number(item.price ?? 0),
                isCombo: item.isCombo,
                comboSize: item.comboSize,
            }))
            .filter((b) => b.quantity > 0);
    }
    if (typeof ticketsData === "object" && ticketsData !== null) {
        return Object.entries(ticketsData)
            .map(([name, val]: [string, any]) => ({
                stand: typeof val === "object" ? val.name || name : name,
                quantity: Number(typeof val === "object" ? val.quantity ?? val.qty ?? 1 : val),
                price: Number(typeof val === "object" ? val.price ?? 0 : 0),
                isCombo: typeof val === "object" ? val.isCombo : undefined,
                comboSize: typeof val === "object" ? val.comboSize : undefined,
            }))
            .filter((b) => b.quantity > 0);
    }
    return [];
}

export async function GET(req: Request) {
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret) {
        const authHeader = req.headers.get("authorization");
        if (authHeader !== `Bearer ${cronSecret}`) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
    }

    try {
        await connectDB();
        const cutoff = new Date(Date.now() - 30_000);

        const stuckOrders = await TicketOrder.find({
            paymentStatus: "success",
            isGenerated: false,
            updatedAt: { $lt: cutoff },
        })
            .sort({ createdAt: 1 })
            .limit(25)
            .lean() as any[];

        let reconciled = 0;
        let failed = 0;

        for (const order of stuckOrders) {
            try {
                const batches = normalizeBatches(order.tickets);
                if (batches.length === 0) continue;

                const userDoc = await User.findById(order.user).select("firstName lastName").lean() as any;
                const holderName = userDoc ? `${userDoc.firstName || ""} ${userDoc.lastName || ""}`.trim() || "Guest" : "Guest";

                await generateTickets({
                    eventId: order.event.toString(),
                    userId: order.user.toString(),
                    batches,
                    paymentReference: order.reference,
                    isPaid: true,
                    generatedBy: "online-sale",
                    holderName,
                });

                await TicketOrder.updateOne(
                    { _id: order._id },
                    { $set: { isGenerated: true, generationStatus: "completed" } }
                );
                reconciled++;
            } catch (err) {
                console.error(`[reconcile-tickets] Failed for order ${order._id}:`, err);
                await TicketOrder.updateOne(
                    { _id: order._id },
                    { $set: { generationStatus: "failed" } }
                );
                failed++;
            }
        }

        return NextResponse.json({
            success: true,
            checked: stuckOrders.length,
            reconciled,
            failed,
        });
    } catch (error: any) {
        console.error("[reconcile-tickets] Error:", error);
        return NextResponse.json({ error: error.message || "Reconciliation failed" }, { status: 500 });
    }
}
