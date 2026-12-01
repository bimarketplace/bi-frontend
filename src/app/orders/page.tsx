"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import {
  confirmEscrowReceipt,
  disputeEscrowOrder,
  EscrowOrder,
  getEscrowOrders,
  shipEscrowOrder,
} from "@/lib/escrow";

type OrderRole = "buyer" | "seller";

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(kobo / 100);

export default function OrdersPage() {
  const { data: session, status: sessionStatus } = useSession();
  const accessToken = session?.access_token;
  const [role, setRole] = useState<OrderRole>("buyer");
  const [orders, setOrders] = useState<EscrowOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionOrder, setActionOrder] = useState<string | null>(null);
  const [disputeReasons, setDisputeReasons] = useState<Record<string, string>>({});

  const refreshOrders = async () => {
    if (!accessToken) return;
    setIsLoading(true);
    try {
      setOrders(await getEscrowOrders(accessToken, role));
    } catch (error) {
      console.error("Failed to load escrow orders:", error);
      toast.error(error instanceof Error ? error.message : "Could not load orders.");
    } finally {
      setIsLoading(false);
    }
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
    action: (token: string, id: string) => Promise<unknown>,
    successMessage: string,
  ) => {
    if (!session?.access_token || actionOrder) return;
    setActionOrder(orderId);
    try {
      await action(session.access_token, orderId);
      toast.success(successMessage);
      await refreshOrders();
    } catch (error) {
      console.error("Escrow order action failed:", error);
      toast.error(error instanceof Error ? error.message : "Could not update this order.");
    } finally {
      setActionOrder(null);
    }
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
      toast.success("Dispute submitted. The order is now under review.");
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
        <Link href="/auth/login?callbackUrl=%2Forders" className="mt-5 rounded-full bg-[#008000] px-6 py-3 font-semibold text-white">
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
              onClick={() => setRole(nextRole)}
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
          <Link href="/" className="mt-4 inline-block font-semibold text-[#008000]">Browse marketplace</Link>
        </section>
      ) : (
        <div className="mt-8 space-y-5">
          {orders.map((order) => {
            const busy = actionOrder === order.id;
            const canDispute = role === "buyer" && ["paid", "shipped", "delivered"].includes(order.status);
            return (
              <article key={order.id} className="rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-zinc-500">Order {order.id.slice(0, 8)}</p>
                    <h2 className="mt-1 text-lg font-bold capitalize text-zinc-950">{order.status.split("_").join(" ")}</h2>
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
                      onClick={() => void runOrderAction(order.id, shipEscrowOrder, "Order marked as shipped.")}
                      className="rounded-full bg-[#008000] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? "Updating…" : "Mark shipped"}
                    </button>
                  )}
                  {role === "buyer" && order.status === "shipped" && (
                    <button
                      type="button"
                      disabled={busy || actionOrder !== null}
                      onClick={() => void runOrderAction(order.id, confirmEscrowReceipt, "Receipt confirmed.")}
                      className="rounded-full bg-[#008000] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {busy ? "Updating…" : "Confirm receipt"}
                    </button>
                  )}
                  {canDispute && (
                    <div className="flex w-full flex-col gap-2 sm:flex-row">
                      <input
                        aria-label={`Dispute reason for order ${order.id}`}
                        value={disputeReasons[order.id] ?? ""}
                        onChange={(event) => setDisputeReasons({ ...disputeReasons, [order.id]: event.target.value })}
                        placeholder="Describe an order issue"
                        className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-4 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busy || actionOrder !== null}
                        onClick={() => void submitDispute(order.id)}
                        className="rounded-full border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50"
                      >
                        Report issue
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
