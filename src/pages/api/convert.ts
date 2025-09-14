import type { APIRoute } from "astro";

const FIGMA_TOKEN = import.meta.env.FIGMA_ACCESS_TOKEN || process.env.FIGMA_ACCESS_TOKEN;
const SITE_ORIGIN = "https://figstro.netlify.app";

// CORS preflight
export const OPTIONS: APIRoute = async () =>
  new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": SITE_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    },
  });

// GET environment check
export const GET: APIRoute = async () =>
  new Response(
    JSON.stringify({
      environment: "production",
      timestamp: new Date().toISOString(),
      envCheck: {
        hasFigmaToken: !!FIGMA_TOKEN,
        tokenLength: FIGMA_TOKEN?.length || 0,
        tokenStart: FIGMA_TOKEN?.substring(0, 10) + "..." || "undefined",
      },
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": SITE_ORIGIN,
        Vary: "Origin",
      },
    }
  );

// --------------------------
// Utilities
// --------------------------
const collectTextNodes = (node: any): string[] => {
  if (!node) return [];
  let texts: string[] = [];
  if (node.type === "TEXT" && node.characters) texts.push(node.characters.trim());
  node.children?.forEach((c: any) => texts.push(...collectTextNodes(c)));
  return texts.filter(Boolean);
};

const extractImages = (node: any): string[] => {
  const images: string[] = [];
  const walk = (n: any) => {
    if (!n) return;
    if (n.fills && Array.isArray(n.fills)) {
      n.fills.forEach((fill: any) => {
        if (fill.type === "IMAGE" && fill.imageRef) images.push(fill.imageRef);
      });
    }
    n.children?.forEach(walk);
  };
  walk(node);
  return [...new Set(images)];
};

const extractColor = (node: any): string | null => {
  if (!node?.fills || !Array.isArray(node.fills)) return null;
  const solid = node.fills.find((f: any) => f.type === "SOLID" && f.visible !== false);
  if (!solid || !solid.color) return null;
  const { r, g, b } = solid.color;
  return `#${[r, g, b].map(c => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
};

const extractSpacing = (node: any) => ({
  paddingTop: node?.paddingTop || 0,
  paddingBottom: node?.paddingBottom || 0,
  paddingLeft: node?.paddingLeft || 0,
  paddingRight: node?.paddingRight || 0,
  itemSpacing: node?.itemSpacing || 0,
});

const detectButton = (node: any): boolean => {
  if (!node) return false;
  if (node.name?.toLowerCase().includes("button")) return true;
  if ((node.type === "RECTANGLE" || node.type === "FRAME") && node.children?.length === 1) {
    const child = node.children[0];
    if (child.type === "TEXT" && child.characters?.trim()) return true;
  }
  return false;
};

// --------------------------
// Component Type Detection
// --------------------------
const detectComponentType = (node: any, texts: string[]): string => {
  if (detectButton(node)) return "Button";

  const name = (node.name || "").toLowerCase();
  const text = texts.join(" ").toLowerCase();

  // Navbar
  if (name.includes("nav") || name.includes("menu")) return "Navbar";

  // Hero or Banner (big heading)
  if (name.includes("hero") || name.includes("banner") || text.length > 80) return "Hero";

  // Testimonial
  if (name.includes("testimonial") || name.includes("review") || text.includes("review")) return "Testimonial";

  // Blog
  if (name.includes("blog") || name.includes("article")) return "Blog";

  // Gallery
  if (name.includes("gallery") || name.includes("portfolio") || (node.children?.some((c: any) => c.type === "RECTANGLE" && c.fills?.some((f: any) => f.type === "IMAGE")))) return "Gallery";

  // Footer
  if (name.includes("foot")) return "Footer";

  // Feature / Section fallback
  return texts.length > 3 ? "Feature" : "Section";
};

// --------------------------
// Get top-level frames
// --------------------------
const getTopLevelFrames = (doc: any): any[] => {
  if (!doc || !doc.children) return [];
  const pages = doc.children.filter((c: any) => c.type === "CANVAS");
  if (!pages.length) return [];
  return pages[0].children.filter((c: any) => c.type === "FRAME" || c.type === "COMPONENT");
};

// --------------------------
// POST Handler
// --------------------------
export const POST: APIRoute = async ({ request }) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": SITE_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

  try {
    const formData = await request.formData();
    const figmaURL = formData.get("figmaURL")?.toString();
    if (!figmaURL) return new Response(JSON.stringify({ message: "No Figma URL provided" }), { status: 400, headers });

    const match = figmaURL.match(/\/(?:file|design)\/([a-zA-Z0-9]+)/);
    if (!match) return new Response(JSON.stringify({ message: "Invalid Figma URL" }), { status: 400, headers });
    const fileKey = match[1];

    const res = await fetch(`https://api.figma.com/v1/files/${fileKey}`, {
      headers: { "X-Figma-Token": FIGMA_TOKEN, "User-Agent": "Figstro-App/1.0" },
    });
    if (!res.ok) throw new Error(`Figma API error ${res.status}: ${res.statusText}`);
    const data = await res.json();

    const allFrames = getTopLevelFrames(data.document);
    const processedFrames: any[] = [];
    const seenTypes = new Set<string>(); // only one of each type

    for (const frame of allFrames) {
      const texts = collectTextNodes(frame);
      const images = extractImages(frame);
      const color = extractColor(frame);
      const spacing = extractSpacing(frame);

      const type = detectComponentType(frame, texts);

      if (seenTypes.has(type)) continue; // skip duplicates
      seenTypes.add(type);

      processedFrames.push({
        id: frame.id,
        name: frame.name,
        type,
        texts,
        images,
        color,
        spacing,
        rawNode: frame,
        textCount: texts.length,
      });
    }

    return new Response(JSON.stringify({
      success: true,
      figmaURL,
      fileKey,
      totalFrames: allFrames.length,
      processedFrames,
      embedUrl: `https://www.figma.com/embed?embed_host=astra&url=${encodeURIComponent(figmaURL)}`,
      timestamp: new Date().toISOString(),
    }), { status: 200, headers });

  } catch (err: any) {
    console.error("Convert API error:", err);
    return new Response(JSON.stringify({ success: false, message: err.message, timestamp: new Date().toISOString() }), { status: 500, headers });
  }
};
