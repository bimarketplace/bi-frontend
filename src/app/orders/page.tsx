"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { Cancel01Icon } from "hugeicons-react";
import {
  confirmEscrowReceipt,
  disputeEscrowOrder,
  EscrowOrder,
  getEscrowOrders,
  shipEscrowOrder,
  ShipmentDetails,
} from "@/lib/escrow";
import { loginUrlFor } from "@/lib/callbackUrl";

type OrderRole = "buyer" | "seller";

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(kobo / 100);

const formatDate = (value: string) =>
  new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const STATUS_LABELS: Record<string, string> = {
  pending_payment: "Awaiting payment",
  paid: "Paid, waiting for the vendor",
  shipped: "On its way",
  delivered: "Received",
  disputed: "Issue under review",
  released: "Completed",
  refund_pending: "Refund in progress",
  refunded: "Refunded",
  refund_failed: "Refund failed",
  expired: "Expired",
};

const statusLabel = (status: string) =>
  STATUS_LABELS[status] ?? status.split("_").join(" ");

const dialogClass =
  "w-full max-w-md rounded-t-2xl bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl";

const inputClass =
  "w-full rounded-xl border border-zinc-200 px-4 py-2.5 text-sm text-zinc-900 outline-none focus:border-[#008000]";

function OrderTimeline({ order, role }: { order: EscrowOrder; role: OrderRole }) {
  const steps = [
    { label: "Paid into escrow", date: order.created_at },
    order.shipped_at && {
      label: order.delivery_method === "dispatch" ? "Sent with a dispatch rider" : "Handed over at meetup",
      date: order.shipped_at,
    },
    order.delivered_at && { label: "Buyer confirmed receipt", date: order.delivered_at },
  ].filter((step): step is { label: string; date: string } => Boolean(step));

  const awaitingRelease = ["shipped", "delivered"].includes(order.status) && order.release_at;

  return (
    <div className="mt-4 rounded-xl bg-zinc-50 px-4 py-3 text-sm">
      <ol className="space-y-1.5">
        {steps.map((step) => (
          <li key={step.label} className="flex flex-wrap justify-between gap-2 text-zinc-700">
            <span>{step.label}</span>
            <time className="text-xs text-zinc-500" dateTime={step.date}>{formatDate(step.date)}</time>
          </li>
        ))}
      </ol>
      {awaitingRelease && order.release_at && (
        <p className="mt-2 border-t border-zinc-200 pt-2 text-xs text-zinc-600">
          {role === "buyer"
            ? `Payment goes to the vendor on ${formatDate(order.release_at)} unless you report an issue before then.`
            : `Payment is released to you on ${formatDate(order.release_at)} unless the buyer reports an issue.`}
        </p>
      )}
      {order.status === "released" && role === "seller" && (
        <p className="mt-2 border-t border-zinc-200 pt-2 text-xs text-zinc-600">
          Payment released to your wallet
          {order.commission_kobo > 0 ? `, less ${formatNaira(order.commission_kobo)} commission` : ""}.{" "}
          <Link href="/wallet" className="font-semibold text-[#008000] underline">Withdraw</Link>
        </p>
      )}
    </div>
  );
}

export default function OrdersPage() {
  const { data: session, status: sessionStatus } = useSession();
  const accessToken = session?.access_token;
  const [role, setRole] = useState<OrderRole>("buyer");
  const [orders, setOrders] = useState<EscrowOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionOrder, setActionOrder] = useState<string | null>(null);
  const [disputeReasons, setDisputeReasons] = useState<Record<string, string>>({});
  const [openDispute, setOpenDispute] = useState<string | null>(null);
  const [confirmingOrder, setConfirmingOrder] = useState<EscrowOrder | null>(null);
  const [shippingOrder, setShippingOrder] = useState<EscrowOrder | null>(null);
  const [shipMethod, setShipMethod] = useState<"meetup" | "dispatch">("meetup");
  const [riderName, setRiderName] = useState("");
  const [riderPhone, setRiderPhone] = useState("");

  const refreshOrders = async () => {
    if (!accessToken) return;
    try {
      setOrders(await getEscrowOrders(accessToken, role));
    } catch (error) {
      console.error("Failed to load escrow orders:", error);
      toast.error(error instanceof Error ? error.message : "Could not load orders.");
    }
  };

  const switchRole = (nextRole: OrderRole) => {
    if (nextRole === role) return;
    setOrders([]);
    setIsLoading(true);
    setOpenDispute(null);
    setRole(nextRole);
  };

  useEffect(() => {
    if (sessionStatus === "loading") return;
    if (!accessToken) return;
    let active = true;
    const loadOrders = async () => {
      try {
        const result = await getEscrowOrders(accessToken, role);
        if (active) setOrders(result);
      } catch (error) {
        if (active) {
          console.error("Failed to load escrow orders:", error);
          toast.error(error instanceof Error ? error.message : "Could not load orders.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadOrders();
    return () => {
      active = false;
    };
  }, [accessToken, role, sessionStatus]);

  const runOrderAction = async (
    orderId: string,
    action: (token: string) => Promise<unknown>,
    successMessage: string,
  ) => {
    if (!session?.access_token || actionOrder) return false;
    setActionOrder(orderId);
    try {
      await action(session.access_token);
      toast.success(successMessage);
      await refreshOrders();
      return true;
    } catch (error) {
      console.error("Escrow order action failed:", error);
      toast.error(error instanceof Error ? error.message : "Could not update this order.");
      return false;
    } finally {
      setActionOrder(null);
    }
  };

  const openShipDialog = (order: EscrowOrder) => {
    setShipMethod("meetup");
    setRiderName("");
    setRiderPhone("");
    setShippingOrder(order);
  };

  const submitShipment = async () => {
    if (!shippingOrder) return;
    let shipment: ShipmentDetails = { delivery_method: "meetup" };
    if (shipMethod === "dispatch") {
      if (!riderName.trim() || !riderPhone.trim()) {
        toast.error("Add the rider's name and phone number so the buyer can reach them.");
        return;
      }
      shipment = {
        delivery_method: "dispatch",
        rider_name: riderName.trim(),
        rider_phone: riderPhone.trim(),
      };
    }
    const done = await runOrderAction(
      shippingOrder.id,
      (token) => shipEscrowOrder(token, shippingOrder.id, shipment),
      shipMethod === "dispatch" ? "Order sent. The buyer has been told it is on its way." : "Order marked as handed over.",
    );
    if (done) setShippingOrder(null);
  };

  const submitReceipt = async () => {
    if (!confirmingOrder) return;
    const done = await runOrderAction(
      confirmingOrder.id,
      (token) => confirmEscrowReceipt(token, confirmingOrder.id),
      "Receipt confirmed. Thank you!",
    );
    if (done) setConfirmingOrder(null);
  };

  const submitDispute = async (orderId: string) => {
    const reason = disputeReasons[orderId]?.trim();
    if (!session?.access_token || !reason || actionOrder) {
      if (!reason) toast.error("Add a short reason before opening a dispute.");
      return;
    }
    setActionOrder(orderId);
    try {
      await disputeEscrowOrder(session.access_token, orderId, reason);
      toast.success("Issue reported. The payment stays in escrow while we review it.");
      setOpenDispute(null);
      await refreshOrders();
    } catch (error) {
      console.error("Failed to open order dispute:", error);
      toast.error(error instanceof Error ? error.message : "Could not open a dispute.");
    } finally {
      setActionOrder(null);
    }
  };

  if (sessionStatus !== "loading" && !accessToken) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-3xl flex-col items-center justify-center px-5 text-center">
        <h1 className="text-2xl font-bold text-zinc-950">Sign in to view orders</h1>
        <Link href={loginUrlFor("/orders")} className="mt-5 rounded-full bg-[#008000] px-6 py-3 font-semibold text-white">
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 pb-24 pt-24 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-zinc-950">Escrow orders</h1>
          <p className="mt-2 text-sm text-zinc-600">View order status and take the next available action.</p>
        </div>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/wallet" className="rounded-full border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
          My wallet
        </Link>
        <div className="flex rounded-full border border-zinc-200 p-1" role="group" aria-label="Order role">
          {(["buyer", "seller"] as const).map((nextRole) => (
            <button
              key={nextRole}
              type="button"
              onClick={() => switchRole(nextRole)}
              aria-pressed={role === nextRole}
              className={`rounded-full px-4 py-2 text-sm font-semibold capitalize ${role === nextRole ? "bg-[#008000] text-white" : "text-zinc-600"}`}
            >
              {nextRole === "buyer" ? "Purchases" : "Sales"}
            </button>
          ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <p className="py-16 text-center text-zinc-500">Loading orders…</p>
      ) : orders.length === 0 ? (
        <section className="mt-8 rounded-2xl border border-zinc-100 bg-white p-8 text-center">
          <p className="font-semibold text-zinc-800">No escrow {role === "buyer" ? "purchases" : "sales"} yet.</p>
          {role === "buyer" ? (
            <Link href="/" className="mt-4 inline-block font-semibold text-[#008000]">Browse marketplace</Link>
          ) : (
            <Link href="/products/new" className="mt-4 inline-block font-semibold text-[#008000]">List a product</Link>
          )}
        </section>
      ) : (
        <div className="mt-8 space-y-5">
          {orders.map((order) => {
            const busy = actionOrder === order.id;
            const canDispute = role === "buyer" && ["paid", "shipped", "delivered"].includes(order.status);
            const isDisputeOpen = openDispute === order.id;
            return (
              <article key={order.id} className="rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-zinc-500">Order {order.id.slice(0, 8)}</p>
                    <h2 className="mt-1 text-lg font-bold text-zinc-950">{statusLabel(order.status)}</h2>
                    <p className="mt-1 text-sm text-zinc-600">
                      {role === "buyer" ? `Seller: ${order.seller_username}` : `Buyer: ${order.buyer_username}`}
                    </p>
                  </div>
                  <p className="text-lg font-bold text-[#008000]">{formatNaira(order.amount_kobo)}</p>
                </div>

                <ul className="mt-4 divide-y divide-zinc-100 border-y border-zinc-100">
                  {order.items.map((item, index) => (
                    <li key={`${order.id}-${index}`} className="flex justify-between gap-4 py-3 text-sm">
                      <span className="text-zinc-700">{item.title} × {item.quantity}</span>
                      <span className="shrink-0 font-medium text-zinc-900">
                        {formatNaira(item.unit_price_kobo * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 grid gap-1 text-sm text-zinc-600 sm:grid-cols-2">
                  <p>Deliver to: <span className="font-medium text-zinc-800">{order.delivery_full_name}</span></p>
                  <p>Phone: <span className="font-medium text-zinc-800">{order.delivery_phone}</span></p>
                  <p className="sm:col-span-2">Address: <span className="font-medium text-zinc-800">{order.delivery_address}</span></p>
                  {order.delivery_notes && <p className="sm:col-span-2">Notes: {order.delivery_notes}</p>}
                </div>

                <OrderTimeline order={order} role={role} />

                {role === "seller" && order.status === "paid" && (
                  <p className="mt-3 text-xs text-zinc-500">
                    Agree delivery with the buyer in the transaction chat, then mark the order as sent.
                  </p>
                )}
                {role === "buyer" && order.status === "paid" && (
                  <p className="mt-3 text-xs text-zinc-500">
                    Your payment is safe in escrow. Use the transaction chat to agree delivery with the vendor.
                  </p>
                )}

                <div className="mt-5 flex flex-wrap gap-3">
                  {order.conversation_id !== null && (
                    <Link
                      href={`/chat/${order.conversation_id}`}
                      className="rounded-full border border-emerald-200 px-5 py-2.5 text-sm font-semibold text-[#008000] hover:bg-emerald-50"
                    >
                      Open transaction chat
                    </Link>
                  )}
                  {role === "seller" && order.status === "paid" && (
                    <button
                      type="button"
                      disabled={busy || actionOrder !== null}
                      onClick={() => openShipDialog(order)}
                      className="rounded-full bg-[#008000] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? "Updating…" : "Mark as sent"}
                    </button>
                  )}
                  {role === "buyer" && order.status === "shipped" && (
                    <button
                      type="button"
                      disabled={busy || actionOrder !== null}
                      onClick={() => setConfirmingOrder(order)}
                      className="rounded-full bg-[#008000] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? "Updating…" : "Confirm receipt"}
                    </button>
                  )}
                  {canDispute && !isDisputeOpen && (
                    <button
                      type="button"
                      disabled={actionOrder !== null}
                      onClick={() => setOpenDispute(order.id)}
                      className="rounded-full border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50"
                    >
                      Report an issue
                    </button>
                  )}
                  {canDispute && isDisputeOpen && (
                    <div className="flex w-full flex-col gap-2 sm:flex-row">
                      <input
                        aria-label={`Dispute reason for order ${order.id}`}
                        autoFocus
                        value={disputeReasons[order.id] ?? ""}
                        onChange={(event) => setDisputeReasons({ ...disputeReasons, [order.id]: event.target.value })}
                        placeholder="What went wrong with this order?"
                        className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-4 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busy || actionOrder !== null}
                        onClick={() => void submitDispute(order.id)}
                        className="rounded-full border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50"
                      >
                        {busy ? "Sending…" : "Submit issue"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenDispute(null)}
                        className="rounded-full px-4 py-2.5 text-sm font-semibold text-zinc-600 hover:bg-zinc-50"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {confirmingOrder && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 sm:items-center">
          <section role="dialog" aria-modal="true" aria-labelledby="confirm-receipt-title" className={dialogClass}>
            <div className="flex items-center justify-between">
              <h2 id="confirm-receipt-title" className="text-lg font-semibold text-zinc-950">Confirm you received it?</h2>
              <button
                type="button"
                onClick={() => setConfirmingOrder(null)}
                aria-label="Close"
                className="rounded-full p-1 text-zinc-600 hover:bg-zinc-100"
              >
                <Cancel01Icon size={22} />
              </button>
            </div>
            <p className="mt-3 text-sm leading-6 text-zinc-600">
              Only confirm once you have the item from {confirmingOrder.seller_username} and are happy with it.
              Confirming starts the release of {formatNaira(confirmingOrder.amount_kobo)} to the vendor.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                disabled={actionOrder !== null}
                onClick={() => void submitReceipt()}
                className="rounded-full bg-[#008000] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {actionOrder ? "Confirming..." : "Yes, I received it"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenDispute(confirmingOrder.id);
                  setConfirmingOrder(null);
                }}
                className="rounded-full border border-red-200 px-6 py-3 text-sm font-semibold text-red-700"
              >
                There is a problem
              </button>
            </div>
          </section>
        </div>
      )}

      {shippingOrder && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 sm:items-center">
          <section role="dialog" aria-modal="true" aria-labelledby="ship-order-title" className={dialogClass}>
            <div className="flex items-center justify-between">
              <h2 id="ship-order-title" className="text-lg font-semibold text-zinc-950">How is this order going out?</h2>
              <button
                type="button"
                onClick={() => setShippingOrder(null)}
                aria-label="Close"
                className="rounded-full p-1 text-zinc-600 hover:bg-zinc-100"
              >
                <Cancel01Icon size={22} />
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-3" role="radiogroup" aria-label="Delivery method">
              {([
                { id: "meetup", title: "Meetup", description: "You handed the item to the buyer in person." },
                { id: "dispatch", title: "Dispatch rider", description: "A rider is taking the item to the buyer." },
              ] as const).map((option) => {
                const isSelected = shipMethod === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setShipMethod(option.id)}
                    className={`flex min-h-[64px] w-full items-center justify-between rounded-[14px] border px-3 py-3 text-left ${isSelected ? "border-[#c9c9c9]" : "border-[#ededed]"}`}
                  >
                    <span className="min-w-0 pr-3">
                      <span className="block text-sm font-semibold text-[#171717]">{option.title}</span>
                      <span className="mt-1 block text-xs text-zinc-500">{option.description}</span>
                    </span>
                    <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#333]">
                      {isSelected && <span className="h-2 w-2 rounded-full bg-[#008000]" />}
                    </span>
                  </button>
                );
              })}
            </div>
            {shipMethod === "dispatch" && (
              <div className="mt-3 flex flex-col gap-3">
                <input
                  aria-label="Rider name"
                  value={riderName}
                  onChange={(event) => setRiderName(event.target.value)}
                  placeholder="Rider's name"
                  className={inputClass}
                />
                <input
                  type="tel"
                  aria-label="Rider phone number"
                  value={riderPhone}
                  onChange={(event) => setRiderPhone(event.target.value)}
                  placeholder="Rider's phone number"
                  className={inputClass}
                />
              </div>
            )}
            <button
              type="button"
              disabled={actionOrder !== null}
              onClick={() => void submitShipment()}
              className="mt-5 w-full rounded-full bg-[#008000] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {actionOrder ? "Updating..." : "Mark as sent"}
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
