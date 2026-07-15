import type { APIRoute } from "astro";
import Stripe from "stripe";
import { resetCredits } from "@/lib/appwrite";

const stripe = new Stripe(import.meta.env.STRIPE_SECRET_KEY!, { apiVersion: "2025-08-27.basil" });
const WEBHOOK_SECRET = import.meta.env.STRIPE_WEBHOOK_SECRET!;

export const POST: APIRoute = async ({ request }) => {
  const payload = await request.text();
  const sig = request.headers.get("stripe-signature");

  if (!sig) {
    console.error("Missing Stripe signature header");
    return new Response("Missing signature", { status: 400 });
  }

  let event: Stripe.Event;

  try {
    // ⚡ Production: verify signature
    event = stripe.webhooks.constructEvent(payload, sig, WEBHOOK_SECRET);
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return new Response("Webhook Error", { status: 400 });
  }

  console.log("Webhook received:", event.type);

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const userID = session.metadata?.userID;

    if (!userID) {
      console.warn("No userID found in session metadata");
    } else {
      try {
        await resetCredits(userID); // Appwrite function to reset credits
        console.log(`Credits reset for user: ${userID}`);
      } catch (err) {
        console.error(`Failed to reset credits for user ${userID}:`, err);
      }
    }
  }

  return new Response(JSON.stringify({ received: true }), { status: 200 });
};