import type { APIRoute } from "astro";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2025-08-27.basil" });

export const POST: APIRoute = async ({ request }) => {
    try {
        const { userID } = await request.json();

        if (!userID) return new Response(JSON.stringify({ error: "Missing userID" }), { status: 400 });

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ["card"],
            line_items: [
                {
                    price: "price_1S7PMGET4gBx5XPty2WWee5R", // Stripe Price ID
                    quantity: 1,
                },
            ],
            mode: "payment",
            success_url: `${process.env.SITE_URL}/converter`,
            cancel_url: `${process.env.SITE_URL}/`,
            metadata: { userID }, // needed for webhook
        });

        return new Response(JSON.stringify({ url: session.url }), { headers: { "Content-Type": "application/json" } });
    } catch (err) {
        console.error("Stripe Checkout session creation failed:", err);
        return new Response(JSON.stringify({ error: "Checkout session creation failed" }), { status: 500 });
    }
};
