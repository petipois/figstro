import type { APIRoute } from "astro";
import { isFigmaAssetURL } from "@/lib/assets";

// Downloads one image or SVG that Figma exported for a conversion, so the
// browser can put it in the zip (Figma's file host doesn't allow
// cross-origin reads). Only Figma's own pre-signed file URLs are accepted,
// redirects aren't followed, and only images come back.

const MAX_BYTES = 5_500_000; // stays under the serverless response limit
const TYPES = /^image\/(png|jpeg|gif|webp|svg\+xml)$/;

export const GET: APIRoute = async ({ url, locals }) => {
  const { userId } = locals.auth();
  if (!userId) return new Response("Sign in to download files.", { status: 401 });

  const target = url.searchParams.get("url") ?? "";
  if (!isFigmaAssetURL(target)) return new Response("Not a Figma file URL.", { status: 400 });

  let res: Response;
  try {
    res = await fetch(target, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  } catch {
    return new Response("Couldn't reach Figma's file host.", { status: 502 });
  }
  if (!res.ok) return new Response("Figma's link has expired or the file is gone. Convert the design again.", { status: 410 });

  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!TYPES.test(type)) return new Response("Not an image.", { status: 415 });
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return new Response("File too large to proxy.", { status: 413 });

  const body = await res.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return new Response("File too large to proxy.", { status: 413 });

  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // An SVG opened from here directly can't run anything.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
};
