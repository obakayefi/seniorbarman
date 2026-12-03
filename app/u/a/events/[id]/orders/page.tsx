"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowLeft, Search, Loader2, CheckCircle, Clock, AlertCircle,
  Ticket, Wallet, ShoppingBag, Calculator, RefreshCw, Sparkles, MapPin, Calendar
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DataTable, ColumnDef } from "@/components/ui/data-table";
import { toast } from "sonner";
import api from "@/lib/axios";

function formatDateOrFallback(value: unknown, pattern: string) {
  if (value == null || value === "") return "Date unavailable";
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : format(date, pattern);
}

export default function EventTicketOrdersPage() {
  const params = useParams();
  const eventId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "pending" | "failed">("all");
  const [generatingRef, setGeneratingRef] = useState<string | null>(null);

  // Pagination is server-side so each request only returns the current page.
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const requestId = useRef(0);
  const loadedDataForEvent = useRef<string | null>(null);

  const fetchOrders = useCallback(async (showInitialLoader = false) => {
    const currentRequestId = ++requestId.current;
    if (showInitialLoader) setLoading(true);
    else setRefreshing(true);
    setLoadError(null);
    try {
      const query = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        status: statusFilter,
        search: searchTerm.trim(),
      });
      const res = await api.get(`/admin/events/${eventId}/orders?${query.toString()}`);
      if (res.data.success) {
        if (requestId.current === currentRequestId) {
          setData(res.data);
          loadedDataForEvent.current = eventId;
        }
      } else {
        throw new Error("Failed to fetch ticket orders");
      }
    } catch (err: any) {
      if (requestId.current === currentRequestId) {
        const message = err.response?.data?.error || err.message || "Error loading ticket orders";
        setLoadError(message);
        toast.error(message);
      }
    } finally {
      if (requestId.current === currentRequestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [eventId, page, limit, statusFilter, searchTerm]);

  useEffect(() => {
    if (!eventId) return;
    const showInitialLoader = loadedDataForEvent.current !== eventId;
    if (showInitialLoader) {
      setData(null);
      setLoading(true);
      setPage(1);
    }
    const timer = window.setTimeout(() => void fetchOrders(showInitialLoader), searchTerm ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      requestId.current += 1;
    };
  }, [eventId, fetchOrders, searchTerm]);

  const handleGenerateTickets = async (reference: string) => {
    setGeneratingRef(reference);
    try {
      const res = await api.get(`/ticket-order?reference=${encodeURIComponent(reference)}`);
      if (res.status === 202 && res.data.processing) {
        toast.info("Ticket generation is still processing. Refresh shortly to check its status.");
      } else if (res.status === 200 && Array.isArray(res.data.createdTickets) && res.data.createdTickets.length > 0) {
        toast.success("Tickets generated successfully!");
      } else {
        toast.error("Ticket generation did not return any tickets. Check the order status and retry if needed.");
      }
      await fetchOrders(false);
    } catch (err: any) {
      toast.error("Generation failed: " + (err.response?.data?.error || err.message));
    } finally {
      setGeneratingRef(null);
    }
  };

  // Column definitions for reusable DataTable
  const columns: ColumnDef<any>[] = [
    {
      header: "Order Reference",
      cell: (order) => (
        <div className="space-y-0.5">
          <span className="font-mono font-bold text-foreground text-xs">{order.reference}</span>
          <div className="text-[10px] text-muted-foreground font-medium">
            {formatDateOrFallback(order.createdAt, "MMM dd, yyyy · HH:mm")}
          </div>
        </div>
      ),
    },
    {
      header: "Buyer Details",
      cell: (order) => (
        <div className="flex flex-col text-xs">
          <span className="font-bold text-foreground">
            {order.user?.firstName} {order.user?.lastName}
          </span>
          <span className="text-[11px] text-muted-foreground font-mono">{order.user?.email}</span>
        </div>
      ),
    },
    {
      header: "Purchased Tiers",
      cell: (order) => (
        <div className="space-y-1">
          {order.parsedTickets?.map((item: any, idx: number) => (
            <div key={idx} className="text-xs flex items-center gap-1.5">
              <span className="font-semibold text-foreground">{item.name}</span>
              <span className="text-muted-foreground font-bold text-[11px]">
                {item.isCombo && Number(item.comboSize) > 1
                  ? `${item.quantity} pack(s) · ${item.quantity * item.comboSize} passes`
                  : `x${item.quantity}`}
              </span>
              <span className="text-muted-foreground text-[10px]">
                {item.priceMissing
                  ? "(price unavailable)"
                  : `(₦${(item.price || 0).toLocaleString()}${item.isCombo && Number(item.comboSize) > 1 ? " / pack" : ""})`}
              </span>
            </div>
          ))}
        </div>
      ),
    },
    {
      header: "Order Amount",
      cell: (order) => (
        <span
          title={order.totalAmountSource === "free" ? "Free order; no payment required" : order.totalAmountSource === "verified" ? "Verified payment amount" : order.totalAmountSource === "estimated" ? "Estimated from the ticket selections; verified amount is unavailable" : order.totalAmountSource === "unavailable" ? "Amount cannot be reconstructed from this legacy order" : "Expected amount from the ticket selections; payment is not confirmed"}
          className="font-black text-sm text-emerald-600 dark:text-emerald-400"
        >
          {order.totalAmount == null ? "Unavailable" : `${order.totalAmountIsEstimated ? "~" : ""}₦${order.totalAmount.toLocaleString()}`}
        </span>
      ),
    },
    {
      header: "Payment Status",
      cell: (order) => {
        if (order.paymentStatus === "success" && order.isFreeOrder) {
          return <Badge variant="outline" className="text-sky-600 border-sky-500/30 text-[10px] font-bold py-0.5">Free</Badge>;
        }
        if (order.paymentStatus === "success") {
          return (
            <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold py-0.5">
              <CheckCircle className="h-3 w-3 mr-1" /> Paid
            </Badge>
          );
        }
        if (order.paymentStatus === "failed") {
          return (
            <Badge variant="destructive" className="text-[10px] font-bold py-0.5">
              <AlertCircle className="h-3 w-3 mr-1" /> Failed
            </Badge>
          );
        }
        return (
          <Badge variant="outline" className="text-amber-600 border-amber-500/30 text-[10px] font-bold py-0.5">
            <Clock className="h-3 w-3 mr-1" /> Pending
          </Badge>
        );
      },
    },
    {
      header: "Generation Status",
      headerClassName: "text-right",
      className: "text-right",
      cell: (order) => {
        const generationStatus = order.generationStatus || "pending";
        const generationStartedAt = order.generationStartedAt ? new Date(order.generationStartedAt).getTime() : 0;
        const isActivelyProcessing = generationStatus === "processing"
          && generationStartedAt > 0
          && Date.now() - generationStartedAt < 10 * 60 * 1000;

        if (order.isGenerated || generationStatus === "completed") {
          return (
            <span className="inline-flex items-center text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle className="h-3.5 w-3.5 mr-1" /> Generated
            </span>
          );
        }
        if (isActivelyProcessing) {
          return <span className="inline-flex items-center text-xs text-amber-600"><Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Processing</span>;
        }
        return (
          <div className="flex items-center justify-end gap-2">
            <span className={`text-xs ${generationStatus === "failed" ? "text-red-500" : "text-muted-foreground"}`}>
              {generationStatus === "failed" ? "Generation Failed" : generationStatus === "processing" ? "Processing Stale Order" : "Not Generated"}
            </span>
            {order.paymentStatus === "success" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleGenerateTickets(order.reference)}
                disabled={generatingRef === order.reference}
                className="h-7 text-[10px] font-bold text-orange-600 border-orange-500/30 hover:bg-orange-50"
              >
                {generatingRef === order.reference ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  generationStatus === "failed" || generationStatus === "processing" ? "Retry" : "Generate Now"
                )}
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-background text-muted-foreground gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-orange-500" />
        <p className="text-sm font-medium animate-pulse">Calculating event ticket orders & revenue...</p>
      </div>
    );
  }

  if (!data?.event) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-background text-muted-foreground gap-4">
        <p className="text-xl">{loadError || "Event could not be loaded"}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void fetchOrders(true)}>Retry</Button>
          <Button asChild variant="outline">
            <Link href="/u/a/events/manage">Back to Management</Link>
          </Button>
        </div>
      </div>
    );
  }

  const { event, summary } = data;
  const eventTitle =
    event.type === "sports"
      ? `${event.homeTeam?.name || event.homeTeam} vs ${event.awayTeam?.name || event.awayTeam}`
      : event.title;

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto space-y-8 min-h-screen bg-background text-foreground pb-24">
      {/* Header Container with enhanced padding & styling */}
      <div className="p-6 sm:p-8 bg-card border border-border rounded-lg shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <Link
              href={`/u/a/events/${eventId}`}
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-xs font-semibold uppercase tracking-wider group"
            >
              <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
              Back to Event Dashboard
            </Link>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <Badge variant="outline" className="text-[10px] uppercase font-bold bg-orange-500/10 border-orange-500/30 text-orange-500 px-2.5 py-0.5 rounded-md">
                  Ticket Orders & Revenue Report
                </Badge>
                <span className="text-xs text-muted-foreground font-mono">Ref: {event._id.slice(-8)}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-foreground tracking-tight">{eventTitle}</h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground font-medium pt-1">
                <span className="flex items-center gap-1.5">
                  <Calendar size={14} className="text-orange-500" />
                  {formatDateOrFallback(event.date, "EEEE, MMMM dd, yyyy")}
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin size={14} className="text-orange-500" />
                  {event.venue}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button variant="outline" size="sm" onClick={() => void fetchOrders(false)} disabled={refreshing} className="h-10 px-4 font-semibold rounded-md">
              <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button asChild size="sm" className="bg-orange-500 hover:bg-orange-600 text-white font-bold h-10 px-4 rounded-md shadow-xs shadow-orange-500/20">
              <Link href={`/u/a/events/${eventId}/generate-wizard`}>
                <Sparkles className="h-4 w-4 mr-2" /> Print Tickets for Sale
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          Couldn’t refresh orders. The table may show older data. {loadError}
          <Button variant="outline" size="sm" onClick={() => void fetchOrders(false)} className="ml-3">Retry</Button>
        </div>
      )}

      {/* Financial Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="bg-card border-border shadow-xs rounded-lg p-6 space-y-2">
          <CardHeader className="flex flex-row items-center justify-between p-0 pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground tracking-wider">
              Total Paid Revenue
            </CardTitle>
            <Wallet className="h-5 w-5 text-emerald-500" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
              {summary.totalPaidRevenueEstimated ? "~" : ""}₦{summary.totalPaidRevenue.toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground font-medium mt-1">
              From successful payments, including ungenerated orders
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-xs rounded-lg p-6 space-y-2">
          <CardHeader className="flex flex-row items-center justify-between p-0 pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground tracking-wider">
              Paid Tickets Sold
            </CardTitle>
            <Ticket className="h-5 w-5 text-orange-500" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="text-2xl sm:text-3xl font-black text-foreground">{summary.totalTicketsSold}</div>
            <p className="text-[11px] text-muted-foreground font-medium mt-1">
              Confirmed issued passes, including combo passes
              {(summary.ungeneratedPaidPassesCount || 0) > 0 && (
                <span className="text-amber-600 dark:text-amber-400 font-bold"> (+{summary.ungeneratedPaidPassesCount} awaiting generation)</span>
              )}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-xs rounded-lg p-6 space-y-2">
          <CardHeader className="flex flex-row items-center justify-between p-0 pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground tracking-wider">
              Successful Orders
            </CardTitle>
            <CheckCircle className="h-5 w-5 text-blue-500" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="text-2xl sm:text-3xl font-black text-foreground">{summary.successfulOrders}</div>
            <p className="text-[11px] text-muted-foreground font-medium mt-1">
              Out of {summary.totalOrders} total order attempts
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-xs rounded-lg p-6 space-y-2">
          <CardHeader className="flex flex-row items-center justify-between p-0 pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground tracking-wider">
              Pending / Failed
            </CardTitle>
            <AlertCircle className="h-5 w-5 text-amber-500" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="text-2xl sm:text-3xl font-black text-foreground">
              {summary.pendingOrders + summary.failedOrders}
            </div>
            <p className="text-[11px] text-muted-foreground font-medium mt-1">
              {summary.pendingOrders} pending · {summary.failedOrders} failed
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Calculation & Ticket Tier Breakdown Card */}
      <Card className="border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-950/10 rounded-lg p-6 sm:p-8 space-y-4">
        <CardHeader className="p-0 pb-2 space-y-1">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <CardTitle className="text-lg font-bold text-foreground">
              Revenue Calculation Breakdown
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Issued paid-ticket breakdown; combo pack prices are counted once per pack. Paid orders awaiting ticket generation are not listed here.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0 space-y-4">
          {summary.tierBreakdown && summary.tierBreakdown.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {summary.tierBreakdown.map((tier: any, idx: number) => (
                <div key={idx} className="bg-background border rounded-md p-4 space-y-1.5 text-xs shadow-xs">
                  <div className="flex items-center justify-between font-bold text-foreground">
                    <span>{tier.name}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-black">₦{tier.totalRevenue.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground text-[11px]">
                    <span>Calculation:</span>
                    <span className="font-mono">{tier.qtySold} issued passes</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground italic">
              No paid tickets have been issued for this event yet. Paid but ungenerated orders are excluded from this breakdown.
            </p>
          )}

          <div className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-semibold">
            <span className="text-muted-foreground">Formula:</span>
            <span className="font-mono bg-background px-4 py-2 rounded-md border text-foreground shadow-xs">
              Total Paid Revenue = sum of verified successful order amounts = <strong className="text-emerald-600 dark:text-emerald-400 font-black">{summary.totalPaidRevenueEstimated ? "~" : ""}₦{summary.totalPaidRevenue.toLocaleString()}</strong>
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Filter and Search Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-card border rounded-lg shadow-xs">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by buyer name, email, or ref..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
              className="pl-9 h-10 text-xs rounded-md"
            />
          </div>

          <div className="flex items-center gap-1 bg-muted p-1 rounded-md text-xs font-semibold w-full sm:w-auto justify-end">
            {(["all", "success", "pending", "failed"] as const).map((status) => (
              <button
                key={status}
                onClick={() => { setStatusFilter(status); setPage(1); }}
                className={`px-3.5 py-2 rounded-md capitalize transition-colors ${statusFilter === status
                  ? "bg-background text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                {status} ({data?.statusCounts?.[status] || 0})
              </button>
            ))}
          </div>
        </div>

        {/* Paginated Data Table */}
        <DataTable
          columns={columns}
          data={data?.orders || []}
          loading={refreshing}
          emptyMessage="No ticket orders found matching your criteria."
          emptyIcon={<ShoppingBag className="h-10 w-10 opacity-40" />}
          pagination={data?.pagination}
          onPageChange={(p) => setPage(p)}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
          limitOptions={[5, 10, 20, 50]}
        />
      </div>
    </div>
  );
}
