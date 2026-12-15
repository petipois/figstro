import { clerkMiddleware, createRouteMatcher } from "@clerk/astro/server";

// Pages that need a signed-in user. API routes check auth themselves.
const isProtectedRoute = createRouteMatcher(["/converter(.*)", "/checkout(.*)", "/profile(.*)"]);

export const onRequest = clerkMiddleware((auth, context) => {
  const { userId, redirectToSignIn } = auth();
  if (!userId && isProtectedRoute(context.request)) {
    return redirectToSignIn();
  }
});
