// src/pages/api/user-count.ts
import type { APIRoute } from "astro";
import { getTotalUserCount } from "../../lib/appwrite"; // Adjust this import path to match your file structure

export const GET: APIRoute = async () => {
  try {
    const count = await getTotalUserCount();
    
    return new Response(
      JSON.stringify({ count }), 
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          // Optional: Add cache headers if you want to avoid hitting the DB on every single page view
          "Cache-Control": "public, max-age=60" 
        }
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: "Failed to fetch stats", count: 0 }), // fallback static count
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};