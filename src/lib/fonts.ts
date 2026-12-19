// Fonts used by a design, and how to load them. Families on Google Fonts get
// a stylesheet link with just the weights and styles the design uses; any
// other family (a system or licensed font) gets a note to add it yourself.

export interface FontUse {
  family: string;
  /** "400", "700", "400i" (italic), sorted. */
  styles: string[];
}

export interface ResolvedFont extends FontUse {
  /** Google Fonts stylesheet for this family, or null when it isn't on Google Fonts. */
  href: string | null;
}

const MAX_NODES = 5000;
const MAX_FAMILIES = 8;

const cleanFamily = (f: unknown) => String(f ?? "").replace(/[^\w .-]/g, "").trim().slice(0, 60);
const weightOf = (w: unknown) => {
  const n = Math.round(Number(w) / 100) * 100;
  return n >= 100 && n <= 900 ? n : 400;
};

/** Every family, weight and italic style used by text layers in these frames. */
export function collectFonts(roots: any[]): FontUse[] {
  const map = new Map<string, Set<string>>();
  let count = 0;
  const add = (style: any) => {
    const family = cleanFamily(style?.fontFamily);
    if (!family) return;
    const key = `${weightOf(style.fontWeight ?? 400)}${style.italic ? "i" : ""}`;
    if (!map.has(family)) map.set(family, new Set());
    map.get(family)!.add(key);
  };
  const walk = (node: any) => {
    if (!node || node.visible === false || ++count > MAX_NODES) return;
    if (node.type === "TEXT") {
      add(node.style);
      // Mixed styles within one layer: only the base style is rendered, but load the rest too.
      for (const o of Object.values(node.styleOverrideTable ?? {}) as any[]) {
        if (o && (o.fontFamily || o.fontWeight || o.italic != null)) add({ ...node.style, ...o });
      }
    }
    for (const c of node.children ?? []) walk(c);
  };
  roots.forEach(walk);
  const order = (s: string) => parseInt(s, 10) + (s.endsWith("i") ? 1000 : 0);
  return [...map.entries()].map(([family, set]) => ({ family, styles: [...set].sort((a, b) => order(a) - order(b)) }));
}

/** "Inter 400, 700; Playfair Display 700 italic" */
export function describeFonts(fonts: FontUse[]): string {
  return fonts
    .map((f) => `${f.family} ${f.styles.map((s) => (s.endsWith("i") ? `${s.slice(0, -1)} italic` : s)).join(", ")}`)
    .join("; ");
}

/** The css2 family parameter, e.g. "Inter:ital,wght@0,400;0,700;1,400". */
function familyParam(font: FontUse, withStyles = true): string {
  const name = encodeURIComponent(font.family).replace(/%20/g, "+");
  if (!withStyles) return name;
  const italic = font.styles.some((s) => s.endsWith("i"));
  const tuples = font.styles.map((s) => (italic ? `${s.endsWith("i") ? 1 : 0},${parseInt(s, 10)}` : String(parseInt(s, 10))));
  return `${name}:${italic ? "ital," : ""}wght@${[...new Set(tuples)].sort((a, b) => (a < b ? -1 : 1)).join(";")}`;
}

const CSS2 = "https://fonts.googleapis.com/css2";

async function exists(url: string, signal: AbortSignal): Promise<boolean | null> {
  try {
    const res = await fetch(url, { signal, headers: { "User-Agent": "Mozilla/5.0 Figstro" } });
    await res.body?.cancel().catch(() => {});
    return res.ok;
  } catch {
    return null; // unknown: network error or timeout
  }
}

/**
 * Check each family against Google Fonts. A family that exists but lacks one
 * of the weights falls back to its default style. If Google can't be reached,
 * the link is kept: a missing family only costs one failed stylesheet request.
 */
export async function resolveFonts(fonts: FontUse[], timeoutMs = 2500): Promise<ResolvedFont[]> {
  const signal = AbortSignal.timeout(timeoutMs);
  return Promise.all(
    fonts.slice(0, MAX_FAMILIES).map(async (font) => {
      const full = `${CSS2}?family=${familyParam(font)}&display=swap`;
      const ok = await exists(full, signal);
      if (ok !== false) return { ...font, href: full };
      const plain = `${CSS2}?family=${familyParam(font, false)}&display=swap`;
      return { ...font, href: (await exists(plain, signal)) === false ? null : plain };
    })
  );
}

/** <head> markup that loads the fonts, with notes for the ones it can't. */
export function fontHead(fonts: ResolvedFont[], indent = "    "): string {
  if (!fonts.length) return "";
  const google = fonts.filter((f) => f.href);
  const other = fonts.filter((f) => !f.href);
  const lines: string[] = [];
  if (google.length) {
    lines.push(
      `<link rel="preconnect" href="https://fonts.googleapis.com" />`,
      `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />`,
      ...google.map((f) => `<link rel="stylesheet" href="${f.href!.replace(/&/g, "&amp;")}" />`)
    );
  }
  for (const f of other) {
    lines.push(`<!-- "${f.family.replace(/--/g, "-")}" isn't on Google Fonts: add it with @font-face (or your font host) for weights ${f.styles.join(", ")} -->`);
  }
  return lines.map((l) => indent + l).join("\n");
}
