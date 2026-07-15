import type { APIRoute } from "astro";

const FIGMA_TOKEN = import.meta.env.FIGMA_ACCESS_TOKEN;
const SITE_ORIGIN = "https://figstro.netlify.app";

// --------------------------
// CORS preflight
// --------------------------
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

// --------------------------
// GET environment check
// --------------------------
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

  if (node.type === "TEXT" && node.characters) {
    const text = node.characters.trim();
    if (text) texts.push(text);
  }

  if (node.children && Array.isArray(node.children)) {
    node.children.forEach((child: any) => {
      texts.push(...collectTextNodes(child));
    });
  }

  return texts.filter((t) => t.length > 0);
};

const extractImages = (node: any): string[] => {
  const images: string[] = [];
  const walk = (n: any) => {
    if (!n) return;
    if (n.fills?.some((f: any) => f.type === "IMAGE" && f.imageRef)) {
      images.push(n.id);
    }
    if (n.children) n.children.forEach(walk);
  };
  walk(node);
  return images;
};

const extractColor = (node: any): string | null => {
  if (!node?.fills || !Array.isArray(node.fills)) return null;
  const solid = node.fills.find((f: any) => f.type === "SOLID" && f.visible !== false && f.color);
  if (!solid || !solid.color) return null;
  const { r, g, b, a = 1 } = solid.color;
  const toHex = (c: number) => Math.round(c * 255).toString(16).padStart(2, "0");
  return a < 1
    ? `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${a})`
    : `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

const extractSpacing = (node: any) => ({
  paddingTop: node?.paddingTop || 0,
  paddingBottom: node?.paddingBottom || 0,
  paddingLeft: node?.paddingLeft || 0,
  paddingRight: node?.paddingRight || 0,
  itemSpacing: node?.itemSpacing || 0,
  width: node?.absoluteBoundingBox?.width || 0,
  height: node?.absoluteBoundingBox?.height || 0,
  layoutMode: node?.layoutMode || null,
  primaryAxisSizingMode: node?.primaryAxisSizingMode || null,
  counterAxisSizingMode: node?.counterAxisSizingMode || null,
});

const detectButton = (node: any): boolean => {
  if (!node) return false;
  const name = (node.name || "").toLowerCase();
  if (["button", "btn", "cta"].some((k) => name.includes(k))) return true;

  if (["FRAME", "RECTANGLE", "COMPONENT"].includes(node.type)) {
    const texts = collectTextNodes(node);
    const hasShortText = texts.some((t) => t.length <= 20);
    const hasBackground = node.fills?.some((f: any) => f.type === "SOLID");
    return hasShortText && hasBackground && texts.length <= 2;
  }

  return false;
};

const detectComponentType = (node: any, texts: string[]): string => {
  if (!node) return "Section";
  const name = (node.name || "").toLowerCase();
  const allText = texts.join(" ").toLowerCase();
  const hasImages = extractImages(node).length > 0;

  if (detectButton(node)) return "Button";
  if (["nav", "menu", "header"].some((k) => name.includes(k))) return "Navbar";
  if (["hero", "banner"].some((k) => name.includes(k)) || (texts[0]?.length > 30) || (node.absoluteBoundingBox?.height > 400)) return "Hero";
  if (["foot", "bottom"].some((k) => name.includes(k))) return "Footer";
  if (["cta", "call"].some((k) => name.includes(k)) || ["sign up", "get started", "contact us", "learn more"].some((k) => allText.includes(k))) return "CTA";
  if (["testimonial", "review", "quote"].some((k) => name.includes(k)) || ["testimonial", "review", '"'].some((k) => allText.includes(k))) return "Testimonial";
  if (["blog", "article", "post", "news"].some((k) => name.includes(k))) return "Blog";
  if (["gallery", "portfolio", "showcase"].some((k) => name.includes(k)) || (hasImages && texts.length <= 3)) return "Gallery";
  if (["about"].some((k) => name.includes(k)) || ["about us", "who we are", "our story"].some((k) => allText.includes(k))) return "AboutUs";
  if (["newsletter", "subscribe"].some((k) => name.includes(k)) || ["newsletter", "subscribe", "email", "updates"].some((k) => allText.includes(k))) return "Newsletter";
  if (texts.length >= 2 || ["feature", "service"].some((k) => name.includes(k))) return "Feature";
  if (name.includes("card") || (node.type === "FRAME" && texts.length <= 4 && node.absoluteBoundingBox?.width < 400)) return "Card";

  return "Section";
};

const getTopLevelFrames = (doc: any): any[] => {
  if (!doc || !doc.children) return [];
  const pages = doc.children.filter((c: any) => c.type === "CANVAS");
  const frames: any[] = [];
  for (const page of pages) {
    frames.push(
      ...page.children.filter(
        (c: any) =>
          ["FRAME", "COMPONENT", "INSTANCE", "GROUP"].includes(c.type) &&
          c.visible !== false &&
          c.absoluteBoundingBox?.width > 50 &&
          c.absoluteBoundingBox?.height > 50
      )
    );
  }
  return frames.sort((a: any, b: any) => (a.absoluteBoundingBox?.y || 0) - (b.absoluteBoundingBox?.y || 0));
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
    if (!FIGMA_TOKEN) throw new Error("Figma access token not configured");
    const formData = await request.formData();
    const figmaURL = formData.get("figmaURL")?.toString();
    if (!figmaURL) throw new Error("No Figma URL provided");

    const match = figmaURL.match(/figma\.com\/(?:file|design)\/([a-zA-Z0-9]+)/);
    if (!match) throw new Error("Invalid Figma URL format");

    const fileKey = match[1];
    const figmaResponse = await fetch(`https://api.figma.com/v1/files/${fileKey}`, {
      headers: { "X-Figma-Token": FIGMA_TOKEN, "User-Agent": "Figstro-App/1.0" },
    });
    if (!figmaResponse.ok) {
      const body = await figmaResponse.json().catch(() => null);
      const detail = body?.err || body?.message || figmaResponse.statusText;
      const hint =
        figmaResponse.status === 403
          ? " — this file isn't accessible to the public API. Check that its Figma share setting is \"Anyone with the link\" → Can view (not \"Only people invited\", and not password-protected, since the API can't pass a link password)."
          : "";
      throw new Error(`Figma API error ${figmaResponse.status}: ${detail}${hint}`);
    }

    const data = await figmaResponse.json();
    if (!data.document) throw new Error("Invalid Figma file structure");

    const allFrames = getTopLevelFrames(data.document);
    const processedFrames: any[] = [];
    const typeCount = new Map<string, number>();

    for (const frame of allFrames) {
      const texts = collectTextNodes(frame);
      const images = extractImages(frame);
      const color = extractColor(frame);
      const spacing = extractSpacing(frame);
      let type = detectComponentType(frame, texts);

      // Add numbering to avoid duplicates
      const currentCount = typeCount.get(type) || 0;
      typeCount.set(type, currentCount + 1);
      if (currentCount > 0) type = `${type}${currentCount + 1}`;

      if (texts.length === 0 && images.length === 0 && !color) continue;

      processedFrames.push({
        id: frame.id,
        name: frame.name || type,
        type,
        componentType: type,
        texts: texts.slice(0, 10),
        images,
        color,
        spacing,
        dimensions: {
          width: frame.absoluteBoundingBox?.width || 0,
          height: frame.absoluteBoundingBox?.height || 0,
          x: frame.absoluteBoundingBox?.x || 0,
          y: frame.absoluteBoundingBox?.y || 0,
        },
        textCount: texts.length,
        imageCount: images.length,
        hasBackground: !!color,
      });
    }

    const metadata = {
      fileName: data.name || "Figma Design",
      version: data.version,
      lastModified: data.lastModified,
      totalPages: data.document.children.length,
      processedAt: new Date().toISOString(),
    };

    return new Response(
      JSON.stringify({
        success: true,
        figmaURL,
        fileKey,
        metadata,
        totalFrames: allFrames.length,
        processedFrames,
        skippedFrames: allFrames.length - processedFrames.length,
        componentTypes: Object.fromEntries(typeCount),
        embedUrl: `https://www.figma.com/embed?embed_host=astra&url=${encodeURIComponent(figmaURL)}`,
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers }
    );
  } catch (err: any) {
    console.error("Convert API error:", err);
    return new Response(
      JSON.stringify({ success: false, message: err.message || "Unexpected error", timestamp: new Date().toISOString() }),
      { status: 500, headers }
    );
  }
};