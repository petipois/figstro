import type { APIRoute } from "astro";
import { getTotalUserCount } from "@/lib/appwrite";

export const GET: APIRoute = async () => {
  try {
    const count = await getTotalUserCount();
    return new Response(JSON.stringify({ count }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
    });
  } catch {
    return new Response(JSON.stringify({ count: null }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
};
