import Stripe from "stripe";
import { addCredits } from "./appwrite";
import { fallbackPackPrice, packCredits } from "./consts";

export const stripe = new Stripe(import.meta.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-08-27.basil",
});

export const PRICE_ID: string = import.meta.env.STRIPE_PRICE_ID;

/** Absolute site origin for Stripe redirects. Falls back to the request's own origin. */
export function siteOrigin(request: Request): string {
  const configured = import.meta.env.SITE_URL as string | undefined;
  return (configured || new URL(request.url).origin).replace(/\/$/, "");
}

let priceCache: { label: string; at: number } | null = null;

/** The pack's price as Stripe has it (e.g. "$9.99"), cached for 10 minutes. */
export async function getPackPrice(): Promise<string> {
  if (priceCache && Date.now() - priceCache.at < 10 * 60_000) return priceCache.label;
  try {
    const price = await stripe.prices.retrieve(PRICE_ID);
    if (price.unit_amount == null) return fallbackPackPrice;
    const label = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: price.currency.toUpperCase(),
    }).format(price.unit_amount / 100);
    priceCache = { label, at: Date.now() };
    return label;
  } catch (err) {
    console.error("Could not load Stripe price:", err);
    return fallbackPackPrice;
  }
}

const FULFILLED_KEY = "figstro_fulfilled";

export type FulfillResult =
  | { status: "fulfilled"; credits: number; balance: number }
  | { status: "already_fulfilled"; credits: number }
  | { status: "unpaid" }
  | { status: "invalid"; reason: string };

/**
 * Give the user their credits for a paid Checkout Session — exactly once.
 * Called from both the webhook and the success page, so whichever arrives
 * first does the work. The PaymentIntent's metadata records that it's done.
 */
export async function fulfillCheckout(sessionId: string, expectedUserId?: string): Promise<FulfillResult> {
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  const userID = session.client_reference_id || session.metadata?.userID;
  if (!userID) return { status: "invalid", reason: "Session has no user" };
  if (expectedUserId && userID !== expectedUserId) {
    return { status: "invalid", reason: "Session belongs to another user" };
  }
  if (session.mode !== "payment" || session.payment_status !== "paid") return { status: "unpaid" };

  const credits = Number(session.metadata?.credits) || packCredits;
  const piId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!piId) return { status: "invalid", reason: "Session has no payment" };

  const pi = await stripe.paymentIntents.retrieve(piId);
  if (pi.metadata?.[FULFILLED_KEY]) return { status: "already_fulfilled", credits };

  // Claim first, then credit; release the claim if crediting fails so a retry can succeed.
  await stripe.paymentIntents.update(piId, { metadata: { [FULFILLED_KEY]: new Date().toISOString() } });
  try {
    const balance = await addCredits(userID, credits, session.customer_details?.email ?? undefined);
    return { status: "fulfilled", credits, balance };
  } catch (err) {
    await stripe.paymentIntents.update(piId, { metadata: { [FULFILLED_KEY]: "" } }).catch(() => {});
    throw err;
  }
}

/** True once the payment for this session has been turned into credits. */
export async function isFulfilled(sessionId: string): Promise<boolean> {
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["payment_intent"] });
  const pi = session.payment_intent;
  return typeof pi === "object" && !!pi?.metadata?.[FULFILLED_KEY];
}
