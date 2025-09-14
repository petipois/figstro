import type { APIRoute } from "astro";

const SITE_ORIGIN = import.meta.env.DEV ? "*" : "https://figstro.netlify.app";

// Helper → consistent CORS headers
function corsHeaders(contentType = "application/json") {
  return {
    "Access-Control-Allow-Origin": SITE_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "Content-Type": contentType,
  };
}

/**
 * Extract fileKey and nodeId from a Figma URL
 */
export function parseFigmaURL(figmaURL: string): { fileKey: string; nodeId?: string } | null {
  try {
    const url = new URL(figmaURL);
    const match = url.pathname.match(/\/(?:file|design)\/([a-zA-Z0-9]+)\//);
    if (!match) return null;

    const fileKey = match[1];
    const nodeIdRaw = url.searchParams.get("node-id");
    const nodeId = nodeIdRaw ? nodeIdRaw.replace("-", ":") : undefined;

    return { fileKey, nodeId };
  } catch (err) {
    console.error("Invalid Figma URL:", figmaURL, err);
    return null;
  }
}

// Component counters for unique names
const componentCounters: Record<string, number> = {};
const getUniqueName = (base: string) => {
  componentCounters[base] = (componentCounters[base] || 0) + 1;
  return componentCounters[base] > 1 ? `${base}${componentCounters[base]}` : base;
};

// Recursive text extractor
function extractTexts(node: any): string[] {
  const texts: string[] = [];
  function walk(n: any) {
    if (!n) return;
    if (n.type === "TEXT" && typeof n.characters === "string") {
      texts.push(
        ...n.characters
          .split(/\r?\n/)
          .map((l: string) => l.trim())
          .filter(Boolean)
      );
    }
    if (n.children && Array.isArray(n.children)) {
      n.children.forEach(walk);
    }
  }
  walk(node);
  return texts;
}

// CORS preflight
export const OPTIONS: APIRoute = async () => {
  return new Response(null, { status: 204, headers: corsHeaders() });
};

// POST endpoint
export const POST: APIRoute = async ({ request }) => {
  const headers = corsHeaders();

  try {
    // Parse body
    const body = await request.formData();
    const figmaURL = body.get("figmaURL") as string;
    if (!figmaURL) {
      return new Response(JSON.stringify({ success: false, message: "No Figma URL provided" }), { status: 400, headers });
    }

    const parsed = parseFigmaURL(figmaURL);
    if (!parsed?.fileKey) {
      return new Response(JSON.stringify({ success: false, message: "Invalid Figma URL" }), { status: 400, headers });
    }

    // Reset component counters
    Object.keys(componentCounters).forEach((k) => (componentCounters[k] = 0));

    // Simulate "processed frames" for demo purposes
    // In real implementation, you’d fetch the Figma file via Figma API and extract frames
    const processedFrames = [
      { id: "1", type: "Navbar", texts: ["Home", "About", "Contact"], shouldSkip: false, name: "Navbar" },
      { id: "2", type: "Hero", texts: ["Welcome!", "Start your journey"], shouldSkip: false, name: "Hero" },
      { id: "3", type: "Footer", texts: ["Privacy", "Terms"], shouldSkip: false, name: "Footer" }
    ];

    return new Response(JSON.stringify({
      success: true,
      figmaURL,
      fileKey: parsed.fileKey,
      processedFrames,
      totalFrames: processedFrames.length,
      timestamp: new Date().toISOString()
    }), { status: 200, headers });

  } catch (err: any) {
    console.error("Convert API error:", err);
    return new Response(JSON.stringify({
      success: false,
      message: err instanceof Error ? err.message : String(err),
      timestamp: new Date().toISOString()
    }), { status: 500, headers });
  }
};
