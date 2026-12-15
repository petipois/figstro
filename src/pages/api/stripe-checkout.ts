import type { APIRoute } from "astro";
import { PRICE_ID, siteOrigin, stripe } from "@/lib/stripe";
import { packCredits } from "@/lib/consts";

/**
 * Starts a Stripe Checkout for the signed-in user and redirects to it.
 * Works as a plain form POST (no JS needed). The user comes from the Clerk
 * session, never from the request body, so nobody can buy credits onto
 * someone else's account by mistake or on purpose.
 */
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  const { userId } = locals.auth();
  if (!userId) return redirect("/login?redirect_url=/checkout", 303);

  const origin = siteOrigin(request);
  try {
    const user = await locals.currentUser();
    const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses?.[0]?.emailAddress;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: PRICE_ID, quantity: 1 }],
      client_reference_id: userId,
      customer_email: email,
      metadata: { userID: userId, credits: String(packCredits) },
      payment_intent_data: { metadata: { userID: userId, credits: String(packCredits) } },
      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/checkout?canceled=1`,
    });

    if (!session.url) throw new Error("Stripe returned no Checkout URL");
    return redirect(session.url, 303);
  } catch (err) {
    console.error("Stripe Checkout session creation failed:", err);
    return redirect("/checkout?error=1", 303);
  }
};
