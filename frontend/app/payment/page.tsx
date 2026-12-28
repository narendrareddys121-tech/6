"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type PaymentOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  order_id: string;
  handler: (result: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: PaymentOptions) => { open: () => void };
  }
}

export default function PaymentPage() {
  const [bookingId, setBookingId] = useState("");
  const [result, setResult] = useState("Enter a booking ID to start secure checkout.");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("bookingId");
    if (id) setBookingId(id);
  }, []);

  async function createOrder(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await apiFetch("/payments/order", {
        method: "POST",
        body: JSON.stringify({ bookingId })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Unable to create payment order");
      if (!data.keyId || !data.orderId) throw new Error("Payment provider returned an incomplete order");

      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Could not load Razorpay Checkout"));
          document.body.appendChild(script);
        });
      }

      const RazorpayCheckout = window.Razorpay;
      if (!RazorpayCheckout) throw new Error("Razorpay Checkout did not initialize");
      const checkout = new RazorpayCheckout({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: "PICKUP",
        order_id: data.orderId,
        handler: async (payment) => {
          const verification = await apiFetch("/payments/verify", {
            method: "POST",
            body: JSON.stringify({
              bookingId,
              razorpayOrderId: payment.razorpay_order_id,
              razorpayPaymentId: payment.razorpay_payment_id,
              razorpaySignature: payment.razorpay_signature
            })
          });
          const verified = await verification.json();
          if (!verification.ok || !verified.verified) throw new Error(verified.error?.message || "Payment verification failed");
          setResult(`Payment verified by the server for ${bookingId}.`);
        }
      });
      checkout.open();
      setResult("Checkout opened. Payment is not complete until server-side signature verification succeeds.");
    } catch (error) {
      setResult(error instanceof Error ? error.message : "Checkout failed");
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="lab">
      <span className="eyebrow">SECURE CHECKOUT</span><h1>Payment</h1>
      <form className="lab-card" onSubmit={createOrder} style={{maxWidth:500,display:"grid",gap:12}}>
        <p>Razorpay test mode · verified by the server</p>
        <input value={bookingId} onChange={(event) => setBookingId(event.target.value)} placeholder="Booking ID" required />
        <button className="button" disabled={loading}>{loading ? "Preparing checkout…" : "Pay securely"}</button>
        <div className="result" role="status">{result}</div>
      </form>
    </main>
  );
}
