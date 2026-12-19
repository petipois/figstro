// Reads a Figma file through the REST API and turns its top-level frames
// into the plain data the generator works from.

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

export const getTopLevelFrames = (doc: any): any[] => {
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

/** The file key in a Figma file/design URL, or null. */
export function parseFigmaURL(url: string): string | null {
  const match = url.match(/figma\.com\/(?:file|design|proto)\/([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}

export class FigmaError extends Error {
  constructor(message: string, public status = 502, public code?: "figma_token") {
    super(message);
  }
}

/** Loose shape check for a Figma personal access token (they start with "figd_"). */
export function looksLikeFigmaToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,200}$/.test(token);
}

/** Fetch a Figma file and describe its frames. */
export async function readFigmaFile(fileKey: string, token: string) {
  const res = await fetch(`https://api.figma.com/v1/files/${fileKey}`, {
    headers: { "X-Figma-Token": token, "User-Agent": "Figstro-App/1.0" },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.err || body?.message || res.statusText;
    if (res.status === 401 || (res.status === 403 && /token/i.test(String(detail)))) {
      throw new FigmaError(
        "Figma rejected your access token. It may have expired, been revoked, or be missing the “File content: read” scope. Add a new token and try again.",
        422,
        "figma_token"
      );
    }
    if (res.status === 403 || res.status === 404) {
      throw new FigmaError(
        "Your Figma account can't open this file. Check the link, and make sure the account that created the token has at least view access.",
        422
      );
    }
    if (res.status === 429) throw new FigmaError("Figma is rate-limiting requests right now. Wait a minute and try again.", 503);
    throw new FigmaError(`Figma returned an error (${res.status}): ${detail}`);
  }

  const data = await res.json();
  if (!data.document) throw new FigmaError("That doesn't look like a valid Figma design file.", 422);

  const allFrames = getTopLevelFrames(data.document);
  const frames: any[] = [];

  for (const frame of allFrames) {
    const texts = collectTextNodes(frame);
    const images = extractImages(frame);
    const color = extractColor(frame);
    if (texts.length === 0 && images.length === 0 && !color) continue;

    frames.push({
      id: frame.id,
      name: frame.name,
      type: detectComponentType(frame, texts),
      node: frame, // full layer tree, used by the layout output; never sent to the browser
      texts: texts.slice(0, 10),
      imageCount: images.length,
      color,
      spacing: extractSpacing(frame),
      dimensions: {
        width: frame.absoluteBoundingBox?.width || 0,
        height: frame.absoluteBoundingBox?.height || 0,
      },
    });
  }

  return {
    fileName: (data.name as string) || "Figma design",
    lastModified: data.lastModified as string,
    totalFrames: allFrames.length,
    frames,
  };
}
