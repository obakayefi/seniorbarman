"use client"
import { Button } from "@/components/ui/button"
import { DialogContent } from "@/components/ui/dialog"
import { Crown, Ticket } from "lucide-react"
import { ChangeEvent, useMemo, useState } from "react"
import { toast } from "sonner"
import { sanitizeTicketValue } from "@/lib/utils"
import ConfirmTicketPurchase from "./confirm-purchase"
import BuyTicket from "./buy-ticket"
import { OnPayNow, OnFreeOrder } from "@/lib/helpers";
import { useApp } from "@/context/AppContext";

export function BookRegularEventModal({ event }: { event: any }) {
    const [currentEvent, setCurrentEvent] = useState(event)
    const [eventLoadState, setEventLoadState] = useState<"idle" | "loading" | "ready" | "error">("idle")
    const [eventLoadError, setEventLoadError] = useState("")
    const maxTickets = 400

    // Construct ticket types dynamically
    type DisplayTicketType = {
        id: number;
        name: string;
        price: number;
        icon: any;
        color: string;
        max: number;
        isCombo: boolean;
        comboSize: number;
    };
    const ticketTypes: DisplayTicketType[] = (currentEvent.ticketTypes || []).map((t: any, idx: number) => {
        const isCombo = Boolean(t.isCombo) && Number(t.comboSize || 0) >= 2;
        const comboSize = isCombo ? Math.max(2, Number(t.comboSize) || 3) : 1;
        return {
            id: idx + 1,
            name: t.name,
            price: Number(t.price || 0),
            icon: idx === 1 ? Crown : Ticket,
            color: "text-muted-foreground",
            max: 500,
            isCombo,
            comboSize
        };
    })

    const [payNowLoading, setPayNowLoading] = useState(false)
    const { user } = useApp()
    const [ticketsToPurchase, setTicketsToPurchase] = useState<any[]>(
        []
    )

    const refreshEvent = async () => {
        setEventLoadState("loading")
        setEventLoadError("")
        try {
            const response = await fetch(`/api/events/${event._id}`, { cache: "no-store" })
            const data = await response.json()
            if (!response.ok || !Array.isArray(data.ticketTypes)) {
                throw new Error(data.error || "Could not load the current ticket options.")
            }
            const updatedEvent = { ...event, ...data }
            const currentTypes: DisplayTicketType[] = (data.ticketTypes || []).map((t: any, idx: number) => {
                const isCombo = Boolean(t.isCombo) && Number(t.comboSize || 0) >= 2
                return {
                    id: idx + 1,
                    name: t.name,
                    price: Number(t.price || 0),
                    icon: idx === 1 ? Crown : Ticket,
                    color: "text-muted-foreground",
                    max: 500,
                    isCombo,
                    comboSize: isCombo ? Math.max(2, Number(t.comboSize) || 3) : 1,
                }
            })
            setCurrentEvent(updatedEvent)
            setTicketsToPurchase(currentTypes.map(ticket => ({
                id: ticket.id,
                name: ticket.name,
                price: ticket.price,
                quantity: 0,
                isCombo: ticket.isCombo,
                comboSize: ticket.comboSize,
            })))
            setModalState(0)
            setEventLoadState("ready")
        } catch (error: any) {
            setEventLoadError(error?.message || "Could not load the current ticket options.")
            setEventLoadState("error")
        }
    }
    const [modalState, setModalState] = useState(0)

    const resetForm = () => {
        setTimeout(() => setModalState(0), 1000)
    }

    const totalTickets = ticketsToPurchase.reduce((sum, t) => sum + t.quantity, 0)

    const goBack = () => setModalState(state => {
        if (totalTickets > 1)
            return state - 1
        else
            return state - 2
    })

    const totalPrice = useMemo(() =>
        ticketsToPurchase.reduce((total, t) => total + t.price * t.quantity, 0)
        , [ticketsToPurchase])


    const updateTicketQty = ({ name, max, id, delta }: { id: number, delta: number, name: string; max: number }) => {
        setTicketsToPurchase((_ticketsToPurchase) => {
            return _ticketsToPurchase.map((ticket) => {
                if (ticket.id !== id) return ticket // leave others unchanged

                const newQty = Math.max(0, Math.min(ticket.quantity + delta, max))

                if (newQty === ticket.quantity) {
                    if (newQty === max)
                        toast.error(`You can't buy more than ${max.toLocaleString()} tickets for ${name}`)
                    return ticket
                }
                return { ...ticket, quantity: newQty }
            })
        });
    };

    const onQtyInputChange = (e: ChangeEvent<HTMLInputElement>, { id, name, price, max }: {
        id: number;
        name: string;
        price: number;
        max: number
    }) => {
        const inputValue = e.target.value
        const numericValue = sanitizeTicketValue(inputValue, max)

        if (Number(inputValue) > max) {
            toast.info(`You can't buy more than ${max.toLocaleString()} tickets for the ${name}`);
        }

        if (totalTickets > maxTickets) {
            toast.info(`You can't buy more than ${maxTickets} tickets`);
        }

        setTicketsToPurchase((prev) => {
            const exists = prev.find((t) => t.id === id);

            if (exists) {
                // update existing ticket
                return prev.map((t) =>
                    t.id === id ? { ...t, quantity: numericValue } : t
                );
            } else {
                // add new ticket with combo metadata if available
                const matched = ticketTypes.find(t => t.id === id);
                return [...prev, {
                    id,
                    name,
                    price,
                    quantity: numericValue,
                    isCombo: matched?.isCombo ?? false,
                    comboSize: matched?.comboSize ?? 1
                }];
            }
        });
    }

    const handleOnBuyTicket = async () => {
        if (!user) {
            toast.error("Please login to buy tickets");
            window.location.assign('/auth/login');
            return;
        }
        const paymentPayload = {
            email: user?.email,
            amount: totalPrice,
            eventId: currentEvent._id
        }
        if (totalTickets > 1) {
            setModalState(1)
        } else {
            setPayNowLoading(true)
            try {
                if (totalPrice === 0) {
                    const result = await OnFreeOrder(ticketsToPurchase, currentEvent._id)
                    if (result.success) {
                        toast.success('Tickets generated successfully!')
                        setTimeout(() => window.location.assign('/u/tickets'), 1500)
                    }
                } else {
                    await OnPayNow(paymentPayload, ticketsToPurchase, currentEvent._id)
                }
            } catch (error: any) {
                console.error("Error creating ticket:", error)
                if (String(error.message || "").toLowerCase().includes("no longer available")) {
                    await refreshEvent()
                    toast.error("Ticket options changed while you were booking. We refreshed them; please review your selection and try again.")
                } else {
                    toast.error(error.message || "Failed to process order. Please try again.")
                }
            } finally {
                setPayNowLoading(false)
            }
        }
    }

    const redirectToPayNowModal = () => {
        // console.log('Paying now...')
        // setModalState(2)
    }

    return (
        <DialogContent
            tabIndex={-1}
            onOpenAutoFocus={(focusEvent) => {
                // Keep initial dialog focus off the first quantity control; keyboard users can tab to it.
                focusEvent.preventDefault()
                const dialog = focusEvent.currentTarget as HTMLElement
                dialog.focus()
                void refreshEvent()
            }}
            className="sm:max-w-[650px] w-[95vw] bg-card text-card-foreground border-border rounded-sm shadow-2xl p-6 sm:p-8 overflow-hidden outline-none"
        >
            {eventLoadState === "loading" ? (
                <div className="py-12 text-center text-sm text-muted-foreground" role="status">Loading current ticket options…</div>
            ) : eventLoadState === "error" ? (
                <div className="py-8 text-center">
                    <p className="text-sm text-muted-foreground" role="alert">{eventLoadError}</p>
                    <Button type="button" className="mt-4 bg-orange-500 text-white hover:bg-orange-600" onClick={() => void refreshEvent()}>Try again</Button>
                </div>
            ) : eventLoadState === "ready" && ticketTypes.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">Tickets are no longer available for this event.</div>
            ) : eventLoadState === "ready" && modalState === 0 ? (
                <BuyTicket
                    ticketsToPurchase={ticketsToPurchase}
                    loading={payNowLoading}
                    totalTickets={totalTickets}
                    updateTicketQty={updateTicketQty}
                    handleOnBuyTicket={handleOnBuyTicket}
                    onQtyInputChange={onQtyInputChange}
                    resetForm={resetForm}
                    totalPrice={totalPrice}
                    ticketTypes={ticketTypes}
                />
            ) : eventLoadState === "ready" && modalState === 1 ? (
                <ConfirmTicketPurchase
                    goBack={goBack}
                    eventId={currentEvent._id}
                    redirectToPayNow={redirectToPayNowModal}
                    ticketsToPurchase={ticketsToPurchase}
                    totalPrice={totalPrice}
                />
            ) : null}
        </DialogContent>
    )
}
