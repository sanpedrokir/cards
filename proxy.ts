import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/stripe/webhook",
  // Checks auth itself so it can answer a clear 401 (see the route).
  "/api/scan",
  "/privacy",
  "/support",
  "/.well-known/assetlinks.json",
  // Public "Share my collection" pages.
  "/s/(.*)",
  // Landing page for signed-out visitors (the page itself checks) and the demo.
  "/",
  "/demo",
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) await auth.protect();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
