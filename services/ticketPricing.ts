export type PricedTicketBatch = {
    name: string;
    price: number;
    quantity: number;
    isCombo: boolean;
    comboSize: number;
};

export function priceTicketBatches(ticketTypes: any[], selectedBatches: any[]) {
    if (!Array.isArray(ticketTypes) || !Array.isArray(selectedBatches) || selectedBatches.length === 0) {
        throw new Error("Select at least one ticket type");
    }

    let totalKobo = 0;
    let totalQuantity = 0;
    const batches: PricedTicketBatch[] = [];

    for (const selected of selectedBatches) {
        const name = String(selected?.name || selected?.stand || "").trim();
        const quantity = Number(selected?.quantity);
        if (!name || !Number.isSafeInteger(quantity) || quantity < 1) {
            throw new Error("Ticket selections are invalid");
        }

        const official = ticketTypes.find((ticket) =>
            String(ticket.name || "").trim().toLocaleLowerCase() === name.toLocaleLowerCase()
        );
        if (!official) throw new Error(`Ticket type '${name}' is no longer available`);

        const price = Number(official.price);
        const priceKobo = Math.round(price * 100);
        if (!Number.isFinite(price) || price < 0 || !Number.isSafeInteger(priceKobo)) {
            throw new Error(`Ticket type '${name}' has an invalid price`);
        }
        if (Number(official.max) > 0 && quantity > Number(official.max)) {
            throw new Error(`Quantity exceeds the limit for '${name}'`);
        }

        totalQuantity += quantity;
        if (totalQuantity > 400) throw new Error("Order exceeds the 400-ticket limit");
        totalKobo += priceKobo * quantity;
        batches.push({
            name: String(official.name).trim(),
            price,
            quantity,
            isCombo: Boolean(official.isCombo),
            comboSize: Math.max(1, Math.min(15, Number(official.comboSize) || 1)),
        });
    }

    if (!Number.isSafeInteger(totalKobo)) throw new Error("Order total is too large");
    return { batches, totalKobo, totalQuantity };
}
