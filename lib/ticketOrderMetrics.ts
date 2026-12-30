export function parseOrderTickets(ticketsData: any) {
    if (!ticketsData) return [];
    if (Array.isArray(ticketsData)) {
        return ticketsData.map((value: any, index: number) => {
            if (typeof value === "number") {
                return { name: `Ticket ${index + 1}`, quantity: value, price: 0, priceMissing: true };
            }
            return {
                ...value,
                name: value?.name || value?.type || `Ticket ${index + 1}`,
                quantity: Number(value?.quantity ?? value?.qty ?? 1),
                price: Number(value?.price ?? 0),
                priceMissing: value?.price == null,
            };
        });
    }

    return Object.entries(ticketsData).map(([key, value]: [string, any]) => {
        if (typeof value === "number") return { name: key, quantity: value, price: 0, priceMissing: true };
        return {
            ...value,
            name: value?.name || key,
            quantity: Number(value?.quantity || value?.qty || 1),
            price: Number(value?.price || 0),
            priceMissing: value?.price == null,
        };
    });
}

/** Sum amounts actually confirmed on successful order records, in integer kobo. */
export function summarizePaidOrderRevenue(orders: any[]) {
    let totalKobo = 0;
    let estimated = false;

    for (const order of orders) {
        if (order.paymentStatus !== "success") continue;
        if (order.currency && order.currency !== "NGN") {
            estimated = true;
            continue;
        }

        const amountKobo = Number(order.amountKobo);
        if (Number.isSafeInteger(amountKobo) && amountKobo >= 0) {
            totalKobo += amountKobo;
            continue;
        }

        const items = parseOrderTickets(order.tickets);
        const hasLinePrices = items.length > 0 && items.every((item: any) =>
            !item.priceMissing && Number.isFinite(Number(item.price)) && Number(item.price) >= 0
        );
        if (!hasLinePrices) {
            estimated = true;
            continue;
        }

        estimated = true;
        totalKobo += items.reduce((sum: number, item: any) => {
            const quantity = Number(item.quantity);
            const priceKobo = Math.round(Number(item.price) * 100);
            return Number.isSafeInteger(quantity) && quantity >= 0 && Number.isSafeInteger(priceKobo)
                ? sum + quantity * priceKobo
                : sum;
        }, 0);
    }

    return { totalPaidRevenue: totalKobo / 100, estimated };
}

/** Summarize successful paid orders whose ticket documents have not been generated yet. */
export function summarizeUngeneratedPaidOrders(orders: any[]) {
    const ungeneratedPaidOrders = orders.filter((order) => {
        if (order?.paymentStatus !== "success") return false;
        if (order?.isGenerated || order?.generationStatus === "completed") return false;
        const ref = String(order?.reference || "");
        if (/^FREE-/i.test(ref)) return false;
        const amountKobo = Number(order?.amountKobo);
        if (Number.isSafeInteger(amountKobo)) return amountKobo > 0;
        const items = parseOrderTickets(order?.tickets);
        return items.some((item: any) => Number(item.quantity) > 0 && Number(item.price) > 0);
    });

    const ungeneratedPaidPassesCount = ungeneratedPaidOrders.reduce((sum, order) => {
        const items = parseOrderTickets(order?.tickets);
        const orderPasses = items.reduce((itemSum: number, item: any) => {
            const qty = Number(item.quantity) || 0;
            if (qty <= 0) return itemSum;
            const comboSize = item.isCombo && Number(item.comboSize) >= 2
                ? Math.min(15, Number(item.comboSize))
                : 1;
            return itemSum + qty * comboSize;
        }, 0);
        return sum + orderPasses;
    }, 0);

    const { totalPaidRevenue: ungeneratedPaidRevenue } = summarizePaidOrderRevenue(ungeneratedPaidOrders);

    return {
        ungeneratedPaidOrdersCount: ungeneratedPaidOrders.length,
        ungeneratedPaidPassesCount,
        ungeneratedPaidRevenue,
    };
}
