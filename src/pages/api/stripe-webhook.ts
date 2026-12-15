import type { APIRoute } from "astro";
import type Stripe from "stripe";
import { fulfillCheckout, stripe } from "@/lib/stripe";

const WEBHOOK_SECRET = import.meta.env.STRIPE_WEBHOOK_SECRET!;

/**
 * Stripe → Figstro. Listens for checkout.session.completed and
 * checkout.session.async_payment_succeeded. Fulfilment is idempotent, so
 * Stripe retries and the success page can both call it safely.
 */
export const POST: APIRoute = async ({ request }) => {
  const sig = request.headers.get("stripe-signature");
  if (!sig) return new Response("Missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await request.text(), sig, WEBHOOK_SECRET);
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    try {
      const result = await fulfillCheckout(session.id);
      console.log(`Checkout ${session.id}: ${result.status}`);
    } catch (err) {
      console.error(`Fulfilment failed for ${session.id}:`, err);
      // Non-2xx makes Stripe retry later.
      return new Response("Fulfilment failed", { status: 500 });
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
