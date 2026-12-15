# Figstro: Figma to Astro

Connect your own Figma personal access token, paste a Figma file link, and get one Astro component per top-level frame, plus an `index.astro` that imports them all.

## Stack

Astro (SSR on Netlify) · Vue islands · Tailwind v4 · Clerk (auth) · Appwrite (credit balances) · Stripe Checkout (payments)

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk auth |
| `PUBLIC_APPWRITE_ENDPOINT`, `PUBLIC_APPWRITE_PROJECT_ID`, `PUBLIC_APPWRITE_DB`, `PUBLIC_APPWRITE_TABLE` | Credits table (`user_id`, `credits`, `email`) |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` | One-time price for the credit pack |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the webhook endpoint |
| `SITE_URL` | Optional. Origin for Stripe redirects; defaults to the request origin |

## Figma access

Each user brings their own Figma personal access token (read-only **File content** scope). The converter keeps it in the user's browser (`localStorage`, or `sessionStorage` if they untick "Remember on this device") and sends it in the body of each `/api/convert` request. The server uses it for that one Figma API call and never stores or logs it. No server-side Figma token is needed.

## Payments

1. `/checkout` posts to `/api/stripe-checkout`, which creates a Checkout Session for the **signed-in** user (from Clerk, never from the request body).
2. Stripe calls `/api/stripe-webhook` on `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
3. Stripe redirects to `/checkout/success?session_id=…`, which confirms the payment too.

Whichever of 2 and 3 arrives first adds the credits. The PaymentIntent's metadata (`figstro_fulfilled`) marks the payment as done, so it is only credited once. Credits are **added** to the balance, not reset.

In the Stripe dashboard, add a webhook endpoint `https://<your-site>/api/stripe-webhook` that sends the two events above.

Conversions take a credit only after they succeed (`/api/convert`), using Appwrite's atomic decrement.

## Develop

```sh
npm install
npm run dev
```
