import { describe, expect, it } from "vitest";
import {
    getTicketCheckInStatus,
    getTicketSourceLabel,
    isAttendeeTicket,
    isPaidSoldTicket,
    isPreGeneratedTicket,
    normalizeLeanTicket,
    paidTicketQuery,
    summarizePaidTickets,
} from "./ticketSales";
import { summarizePaidOrderRevenue, summarizeUngeneratedPaidOrders } from "./ticketOrderMetrics";
import { isEventTicketSalesOpen } from "./eventSalesWindow";

describe("ticketSales helpers", () => {
    it("excludes free, admin-granted, and pre-generated tickets from paid sold tickets", () => {
        const onlinePaid = {
            payment: { status: "success", reference: "PSK_12345" },
            ticketType: { name: "VIP", price: 5000 },
            generatedBy: "online-sale",
            isInside: false,
            checkInLogs: [],
        };
        const freeOrder = {
            payment: { status: "success", reference: "FREE-123" },
            ticketType: { name: "Regular", price: 0 },
            generatedBy: "online-sale",
        };
        const adminGrant = {
            payment: { status: "success", reference: "ADMIN-GRANT-abc" },
            ticketType: { name: "VIP", price: 5000 },
        };
        const wizardStock = {
            payment: { status: "success", reference: "TICKET_WIZARD-xyz" },
            ticketType: { name: "VIP", price: 5000 },
            generatedBy: "wizard",
            isInside: false,
            checkInLogs: [],
        };
        const scannedGateStock = {
            payment: { status: "success", reference: "TICKET_WIZARD-gate" },
            ticketType: { name: "Regular", price: 2000 },
            generatedBy: "gate-sale",
            isInside: true,
            checkInLogs: [{ action: "entry", time: new Date().toISOString() }],
        };

        expect(isPaidSoldTicket(onlinePaid)).toBe(true);
        expect(isPaidSoldTicket(freeOrder)).toBe(false);
        expect(isPaidSoldTicket(adminGrant)).toBe(false);
        expect(isPaidSoldTicket(wizardStock)).toBe(false);
        expect(isPaidSoldTicket(scannedGateStock)).toBe(false);

        expect(isPreGeneratedTicket(wizardStock)).toBe(true);
        expect(isPreGeneratedTicket(onlinePaid)).toBe(false);

        expect(isAttendeeTicket(onlinePaid)).toBe(true);
        expect(isAttendeeTicket(freeOrder)).toBe(true);
        expect(isAttendeeTicket(adminGrant)).toBe(true);
        expect(isAttendeeTicket(wizardStock)).toBe(false);
        expect(isAttendeeTicket(scannedGateStock)).toBe(true);

        const query = paidTicketQuery("event-1");
        expect(query.generatedBy.$nin).toEqual(["wizard", "gate-sale"]);
    });

    it("normalizes lean tickets with stand, price, checkInStatus, and sourceLabel", () => {
        const leanCheckedOut = normalizeLeanTicket({
            payment: { status: "success", reference: "ADMIN-GRANT-1" },
            ticketType: { name: "Executive", price: 15000 },
            isInside: false,
            checkInLogs: [{ action: "entry" }, { action: "exit" }],
        });

        expect(leanCheckedOut.stand).toBe("Executive");
        expect(leanCheckedOut.price).toBe(15000);
        expect(leanCheckedOut.checkInStatus).toBe("Checked Out");
        expect(leanCheckedOut.sourceLabel).toBe("Admin Grant");

        expect(getTicketCheckInStatus({ isInside: true, checkInLogs: [] })).toBe("Checked In");
        expect(getTicketCheckInStatus({ isInside: false, checkInLogs: [] })).toBe("Not Checked In");
        expect(getTicketSourceLabel({ payment: { reference: "FREE-1" }, ticketType: { price: 0 } })).toBe("Free");
    });

    it("summarizes combo packs once per comboGroupId", () => {
        const summary = summarizePaidTickets([
            { ticketType: { name: "Group of 4", price: 10000 }, comboGroupId: "grp-1", isInside: true },
            { ticketType: { name: "Group of 4", price: 10000 }, comboGroupId: "grp-1", isInside: false },
            { ticketType: { name: "VIP", price: 5000 }, isInside: true },
        ]);

        expect(summary.totalTicketsSold).toBe(3);
        expect(summary.checkedInCount).toBe(2);
        expect(summary.totalPaidRevenue).toBe(15000);
        expect(summary.tierBreakdown).toEqual([
            { name: "Group of 4", qtySold: 2, totalRevenue: 10000 },
            { name: "VIP", qtySold: 1, totalRevenue: 5000 },
        ]);
    });
});

describe("ticketOrderMetrics & eventSalesWindow", () => {
    it("summarizes ungenerated paid orders including combo pass expansion", () => {
        const orders = [
            {
                paymentStatus: "success",
                isGenerated: false,
                generationStatus: "pending",
                amountKobo: 1000000,
                currency: "NGN",
                reference: "PSK_1",
                tickets: [{ name: "Table of 5", quantity: 1, price: 10000, isCombo: true, comboSize: 5 }],
            },
            {
                paymentStatus: "success",
                isGenerated: true,
                generationStatus: "completed",
                amountKobo: 500000,
                currency: "NGN",
                reference: "PSK_2",
                tickets: [{ name: "Regular", quantity: 1, price: 5000 }],
            },
            {
                paymentStatus: "success",
                isGenerated: false,
                amountKobo: 0,
                currency: "NGN",
                reference: "FREE-1",
                tickets: [{ name: "Free", quantity: 2, price: 0 }],
            },
        ];

        const revenue = summarizePaidOrderRevenue(orders);
        expect(revenue.totalPaidRevenue).toBe(15000);

        const ungenerated = summarizeUngeneratedPaidOrders(orders);
        expect(ungenerated).toEqual({
            ungeneratedPaidOrdersCount: 1,
            ungeneratedPaidPassesCount: 5,
            ungeneratedPaidRevenue: 10000,
        });
    });

    it("keeps sales open whenever not ended/archived and ticketTypes exist, matching checkout", () => {
        const pastStartNotEnded = {
            date: new Date(Date.now() - 3600_000).toISOString(),
            isEnded: false,
            isArchived: false,
            ticketTypes: [{ name: "Regular", price: 1000 }],
        };
        expect(isEventTicketSalesOpen(pastStartNotEnded)).toBe(true);
        expect(isEventTicketSalesOpen({ ...pastStartNotEnded, isEnded: true })).toBe(false);
        expect(isEventTicketSalesOpen({ ...pastStartNotEnded, ticketTypes: [] })).toBe(false);
    });
});
