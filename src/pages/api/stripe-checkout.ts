import type { APIRoute } from "astro";
import Stripe from "stripe";
import { resetCredits } from "@/lib/appwrite";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export const POST: APIRoute = async ({ request }) => {
  try {
    const payload = await request.text();
    const sig = request.headers.get("stripe-signature")!;

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(payload, sig, process.env.STRIPE_WEBHOOK_SECRET!);
    } catch (err) {
      console.error("Webhook signature verification failed.", err);
      return new Response("Webhook Error", { status: 400 });
    }

    // Handle the checkout.session.completed event
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const userID = session.metadata?.userID;

      if (userID) {
        await resetCredits(userID); // Appwrite function to reset credits
        console.log(`Credits reset for user: ${userID}`);
      }
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: "Webhook handling failed" }), { status: 500 });
  }
};
