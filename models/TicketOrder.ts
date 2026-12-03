import { Schema, model, models } from "mongoose";

const TicketOrderSchema = new Schema({
    tickets: {
        type: Object,
        required: true,
    },
    user: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    event: {
        type: Schema.Types.ObjectId,
        ref: 'Event',
        required: true,
    },
    paymentStatus: {
        type: String,
        enum: ['pending', 'success', 'failed'],
        required: true,
        default: 'pending'
    },
    reference: {
        type: String,
        require: true,
    },
    amountKobo: {
        type: Number,
        min: 0,
    },
    currency: {
        type: String,
        default: "NGN",
    },
    isGenerated: {
        type: Boolean,
        default: false,
        required: true
    },
    generationStatus: {
        type: String,
        enum: ["pending", "processing", "completed", "failed"],
        default: "pending",
    },
    generationStartedAt: {
        type: Date,
    }
}, { timestamps: true })

// Force delete model to prevent caching issues in dev
if (models.TicketOrder) {
    delete models.TicketOrder;
}

const TicketOrder = model('TicketOrder', TicketOrderSchema)
export default TicketOrder
