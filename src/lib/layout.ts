// Structural output: walks a Figma frame tree and mirrors it as markup.
// Auto layout maps onto flexbox (direction, gap, padding, alignment, wrap,
// Fill / Hug / Fixed sizing); frames without auto layout and absolutely
// positioned layers are placed with their offsets and constraints.
// Values sitting on Tailwind's default scale use scale classes (p-4),
// everything else uses exact arbitrary values (p-[18px]), which behave the
// same in Tailwind v3 and v4.
//
// With `responsive` on (the default), the output matches Figma at md (768px)
// and wider, and adapts below it: wide rows of blocks stack, other wide rows
// wrap, large padding and headings shrink, and fixed widths stop at the
// screen edge. With `assets`, image fills and vector icons use real files.

import { collectFonts, describeFonts } from "./fonts";

type Axis = "h" | "v";
type Mode = "HORIZONTAL" | "VERTICAL";
type Sizing = "FIXED" | "HUG" | "FILL";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface El {
  tag: string;
  cls: string[];
  attrs?: Record<string, string>;
  comment?: string;
  html?: string; // escaped inline content
  svg?: string; // sanitized inline SVG; classes and attrs go on its root tag
  children?: El[];
}

interface Ctx {
  parent: any | null;
  parentMode: Mode | null; // auto-layout direction of the parent, null if none
  parentStacked: boolean; // parent is a row that becomes a column below md
  isRoot: boolean;
  depth: number;
}

/** Real files for image fills and vector icons, from ./assets. */
export interface AssetPlan {
  /** Figma imageRef → public path, e.g. "/images/hero-photo.jpg". */
  images: Map<string, string>;
  /** Node id → inline SVG markup, or the public path of an .svg file. */
  vectors: Map<string, { svg?: string; src?: string }>;
}

export interface LayoutOptions {
  /** Adds data-fid="<figma node id>" to every element (used by tests). */
  debugIds?: boolean;
  /** Adapt below the md breakpoint (default true). Figma's sizes apply from md up. */
  responsive?: boolean;
  assets?: AssetPlan;
}

const MAX_NODES = 1500;
const MAX_DEPTH = 40;

// Tailwind's default spacing scale, keyed by pixels.
const SCALE = new Map<number, string>([[1, "px"]]);
[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 72, 80, 96].forEach(
  (s) => SCALE.set(s * 4, String(s))
);

const round = (n: number) => Math.round(n * 100) / 100;
const px = (n: number) => `${round(n)}px`;

/** Spacing-style utility: scale token when exact, arbitrary value otherwise. */
function sp(prefix: string, value: number): string {
  const r = round(value);
  const neg = r < 0;
  const token = SCALE.get(Math.abs(r)) ?? `[${px(Math.abs(r))}]`;
  return `${neg ? "-" : ""}${prefix}-${token}`;
}

const hex2 = (c: number) => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, "0");

function toHex(color: any, opacity = 1): string {
  const a = (color?.a ?? 1) * opacity;
  return `#${hex2(color.r)}${hex2(color.g)}${hex2(color.b)}${a < 0.995 ? hex2(a) : ""}`;
}

const visible = (paint: any) => paint && paint.visible !== false && (paint.opacity ?? 1) > 0;

/** Topmost visible paint (Figma lists paints bottom to top). */
function topPaint(paints: any): any | null {
  if (!Array.isArray(paints)) return null;
  for (let i = paints.length - 1; i >= 0; i--) if (visible(paints[i])) return paints[i];
  return null;
}

function gradientCss(paint: any): string | null {
  const stops = paint.gradientStops;
  const [p0, p1] = paint.gradientHandlePositions ?? [];
  if (!Array.isArray(stops) || !p0 || !p1) return null;
  const angle = Math.round((Math.atan2(p1.x - p0.x, -(p1.y - p0.y)) * 180) / Math.PI);
  const list = stops.map((s: any) => `${toHex(s.color, paint.opacity ?? 1)}_${Math.round(s.position * 100)}%`).join(",");
  return `linear-gradient(${(angle + 360) % 360}deg,${list})`;
}

const IMAGE_FIT: Record<string, [string, string]> = {
  FIT: ["object-contain", "bg-contain"],
  TILE: ["object-none", "bg-auto"],
};

/** Background classes. Returns isImage when the top fill is an image, and its file when there is one. */
function fillClasses(node: any, prefix = "bg", assets?: AssetPlan): { cls: string[]; isImage: boolean; src?: string; fit?: string } {
  const paint = topPaint(node.fills);
  if (!paint) return { cls: [], isImage: false };
  if (paint.type === "SOLID") {
    const color = toHex(paint.color, paint.opacity ?? 1);
    const named = color === "#ffffff" ? "white" : color === "#000000" ? "black" : `[${color}]`;
    return { cls: [`${prefix}-${named}`], isImage: false };
  }
  if (paint.type === "GRADIENT_LINEAR" && prefix === "bg") {
    const css = gradientCss(paint);
    return { cls: css ? [`bg-[${css}]`] : [], isImage: false };
  }
  if (paint.type === "IMAGE") {
    const src = paint.imageRef ? assets?.images.get(paint.imageRef) : undefined;
    const [objectFit, bgSize] = IMAGE_FIT[paint.scaleMode] ?? ["object-cover", "bg-cover"];
    if (!src) return { cls: ["bg-gray-200", "bg-cover", "bg-center"], isImage: true };
    const repeat = paint.scaleMode === "TILE" ? "bg-repeat" : "bg-no-repeat";
    return { cls: [`bg-[url(${src})]`, bgSize, "bg-center", repeat], isImage: true, src, fit: objectFit };
  }
  return { cls: [], isImage: false };
}

/** Strokes and effects. Uniform inside/center strokes become inset shadows, so they never shift layout, as in Figma. */
function decorationClasses(node: any): string[] {
  const out: string[] = [];
  const shadows: string[] = [];

  const stroke = topPaint(node.strokes);
  const weight = node.strokeWeight ?? 0;
  if (stroke?.type === "SOLID" && weight > 0) {
    const color = toHex(stroke.color, stroke.opacity ?? 1);
    const sides = node.individualStrokeWeights;
    if (sides) {
      for (const [side, w] of [["t", sides.top], ["r", sides.right], ["b", sides.bottom], ["l", sides.left]] as const) {
        if (w > 0) out.push(w === 1 ? `border-${side}` : `border-${side}-[${px(w)}]`);
      }
      out.push(`border-[${color}]`);
    } else if (node.strokeAlign === "OUTSIDE") {
      out.push("outline", `outline-[${px(weight)}]`, `outline-[${color}]`);
    } else {
      shadows.push(`inset_0_0_0_${px(weight)}_${color}`);
    }
  }

  for (const e of node.effects ?? []) {
    if (e.visible === false) continue;
    if (e.type === "DROP_SHADOW" || e.type === "INNER_SHADOW") {
      const parts = [px(e.offset?.x ?? 0), px(e.offset?.y ?? 0), px(e.radius ?? 0), px(e.spread ?? 0), toHex(e.color)];
      shadows.push(`${e.type === "INNER_SHADOW" ? "inset_" : ""}${parts.join("_")}`);
    } else if (e.type === "LAYER_BLUR" && e.radius) {
      out.push(`blur-[${px(e.radius / 2)}]`);
    } else if (e.type === "BACKGROUND_BLUR" && e.radius) {
      out.push(`backdrop-blur-[${px(e.radius / 2)}]`);
    }
  }
  if (shadows.length) out.push(`shadow-[${shadows.join(",")}]`);

  const radii = node.rectangleCornerRadii;
  if (Array.isArray(radii) && new Set(radii).size > 1) {
    (["tl", "tr", "br", "bl"] as const).forEach((c, i) => radii[i] > 0 && out.push(`rounded-${c}-[${px(radii[i])}]`));
  } else if ((node.cornerRadius ?? 0) > 0) {
    out.push(`rounded-[${px(node.cornerRadius)}]`);
  }

  if (node.opacity != null && node.opacity < 1) out.push(`opacity-[${round(node.opacity)}]`);
  if (node.clipsContent) out.push("overflow-hidden");
  return out;
}

const autoMode = (node: any): Mode | null =>
  node?.layoutMode === "HORIZONTAL" || node?.layoutMode === "VERTICAL" ? node.layoutMode : null;

const isPrimary = (axis: Axis, mode: Mode) => (mode === "HORIZONTAL") === (axis === "h");

const isAbsoluteChild = (node: any, ctx: Ctx) => !ctx.isRoot && (!ctx.parentMode || node.layoutPositioning === "ABSOLUTE");

/** Fill / Hug / Fixed for one axis, from the modern property or the older equivalents. */
function sizing(node: any, axis: Axis, parentMode: Mode | null): Sizing {
  let s: Sizing | undefined = axis === "h" ? node.layoutSizingHorizontal : node.layoutSizingVertical;
  if (!s) {
    if (parentMode && node.layoutPositioning !== "ABSOLUTE") {
      if (isPrimary(axis, parentMode) && node.layoutGrow === 1) s = "FILL";
      else if (!isPrimary(axis, parentMode) && node.layoutAlign === "STRETCH") s = "FILL";
    }
    const own = autoMode(node);
    if (!s && own) {
      const mode = isPrimary(axis, own) ? node.primaryAxisSizingMode : node.counterAxisSizingMode;
      if (mode === "AUTO") s = "HUG";
    }
    if (!s && node.type === "TEXT") {
      const r = node.style?.textAutoResize;
      if (r === "WIDTH_AND_HEIGHT" || (r === "HEIGHT" && axis === "v")) s = "HUG";
    }
  }
  if (s === "FILL" && !parentMode) s = "FIXED";
  return s ?? "FIXED";
}

interface SizeOpts {
  responsive: boolean;
  /** An <img> whose height follows its width below md. */
  media: boolean;
}

/** Width/height classes for a child of an auto-layout parent (or the root). */
function flowSizeClasses(node: any, ctx: Ctx, box: Box, o: SizeOpts): string[] {
  const out: string[] = [];
  const isText = node.type === "TEXT";

  if (ctx.isRoot) {
    // Auto-layout roots stretch to the page; their children keep Figma's sizing.
    // Roots without auto layout keep the design size, since their layers are placed by offsets.
    if (autoMode(node)) {
      out.push("w-full");
      if (sizing(node, "v", null) === "FIXED") out.push(sp("min-h", box.height));
    } else {
      out.push("relative", "mx-auto", "max-w-full", sp("w", box.width), sp("h", box.height));
    }
    return out;
  }

  const sh = sizing(node, "h", ctx.parentMode);
  const sv = sizing(node, "v", ctx.parentMode);
  // Fixed-size images keep their shape below md: full width up to the design width, height from the ratio.
  const fluidMedia = o.responsive && o.media && sh === "FIXED" && sv === "FIXED";
  const stacked = ctx.parentStacked; // parent is horizontal from md, vertical below

  for (const axis of ["h", "v"] as Axis[]) {
    const s = axis === "h" ? sh : sv;
    const primary = !!ctx.parentMode && isPrimary(axis, ctx.parentMode);
    const length = axis === "h" ? box.width : box.height;
    if (s === "FILL") {
      if (primary) out.push(...(stacked ? ["w-full", "md:flex-1", "md:basis-0", "md:min-w-0"] : ["flex-1", "basis-0", axis === "h" ? "min-w-0" : "min-h-0"]));
      else out.push(stacked ? "md:self-stretch" : "self-stretch");
    } else if (s === "FIXED") {
      if (isText && axis === "v") continue; // let text set its own height
      if (axis === "h") {
        if (stacked || fluidMedia) out.push("w-full", sp("max-w", length));
        else {
          out.push(sp("w", length));
          if (o.responsive && length >= 320) out.push("max-w-full");
        }
      } else if (fluidMedia) {
        out.push(`aspect-[${round(box.width)}/${round(box.height)}]`);
      } else if (o.responsive && autoMode(node) && (node.children ?? []).length) {
        // Content may need more room once the screen narrows.
        out.push(sp("min-h", length), sp("md:h", length));
      } else {
        out.push(sp("h", length));
      }
      if (primary) out.push(stacked ? "md:shrink-0" : "shrink-0");
    } else {
      // Hug. Text may wrap and shrink below md, so it never pushes past the screen edge.
      const relax = o.responsive && isText;
      if (primary) out.push(relax && axis === "h" ? "md:shrink-0" : "shrink-0");
      if (isText && axis === "h") out.push(relax ? "md:whitespace-nowrap" : "whitespace-nowrap");
    }
  }
  return out;
}

/** Position and size for a layer placed by offsets (no auto layout, or "absolute position" in auto layout). */
function absoluteClasses(node: any, parent: any, box: Box): string[] {
  const pb: Box = parent.absoluteBoundingBox;
  const out = ["absolute"];
  const x = box.x - pb.x;
  const y = box.y - pb.y;
  const right = pb.width - (x + box.width);
  const bottom = pb.height - (y + box.height);
  const c = node.constraints ?? {};
  const textHug = node.type === "TEXT" && node.style?.textAutoResize === "WIDTH_AND_HEIGHT";
  const isText = node.type === "TEXT";

  const place = (
    mode: string | undefined,
    start: [string, number],
    end: [string, number],
    size: [string, number],
    total: number,
    offset: number,
    skipSize: boolean
  ) => {
    if (mode === "RIGHT" || mode === "BOTTOM") {
      out.push(sp(end[0], end[1]));
      if (!skipSize) out.push(sp(size[0], size[1]));
    } else if (mode === "LEFT_RIGHT" || mode === "TOP_BOTTOM") {
      out.push(sp(start[0], start[1]), sp(end[0], end[1]));
    } else if (mode === "CENTER") {
      const d = round(offset - total / 2);
      out.push(`${start[0]}-[calc(50%${d < 0 ? "_-_" : "_+_"}${px(Math.abs(d))})]`);
      if (!skipSize) out.push(sp(size[0], size[1]));
    } else if (mode === "SCALE") {
      out.push(`${start[0]}-[${round((offset / total) * 100)}%]`);
      if (!skipSize) out.push(`${size[0]}-[${round((size[1] / total) * 100)}%]`);
    } else {
      out.push(sp(start[0], start[1]));
      if (!skipSize) out.push(sp(size[0], size[1]));
    }
  };

  place(c.horizontal, ["left", x], ["right", right], ["w", box.width], pb.width, x, textHug);
  place(c.vertical, ["top", y], ["bottom", bottom], ["h", box.height], pb.height, y, isText);
  if (textHug) out.push("whitespace-nowrap");
  return out;
}

/** True when a row should become a column below md: a wide row holding two or more sizeable blocks. */
function shouldStack(node: any, kids: any[], box: Box): boolean {
  if (autoMode(node) !== "HORIZONTAL" || node.layoutWrap === "WRAP" || (node.itemSpacing ?? 0) < 0 || box.width < 600) return false;
  const blocks = kids.filter(
    (k) => k.layoutPositioning !== "ABSOLUTE" && k.type !== "TEXT" && !isIcon(k) && k.absoluteBoundingBox.width >= 160
  );
  return blocks.length >= 2;
}

const BREAKPOINT_WIDE = 600; // frames at least this wide get smaller padding and gaps below md

function paddingClasses(t: number, r: number, b: number, l: number, prefix = ""): string[] {
  const out: string[] = [];
  if (t === r && r === b && b === l) out.push(sp("p", t));
  else {
    if (t === b) out.push(sp("py", t));
    else {
      if (t) out.push(sp("pt", t));
      if (b) out.push(sp("pb", b));
    }
    if (l === r) out.push(sp("px", l));
    else {
      if (l) out.push(sp("pl", l));
      if (r) out.push(sp("pr", r));
    }
  }
  return out.map((c) => prefix + c);
}

const toScale = (v: number) => Math.round(v / 4) * 4;

function flexClasses(node: any, mode: Mode, box: Box, responsive: boolean, stack: boolean): { cls: string[]; negativeGap: number } {
  const out = ["flex", stack ? "flex-col" : mode === "HORIZONTAL" ? "flex-row" : "flex-col"];
  if (stack) out.push("md:flex-row");
  const wide = responsive && box.width >= BREAKPOINT_WIDE;
  const wrap = node.layoutWrap === "WRAP";
  if (wrap) out.push("flex-wrap");
  // Wide rows that don't stack wrap below md instead of running off the screen.
  const wrapSmall = wide && !stack && !wrap && mode === "HORIZONTAL" && (node.itemSpacing ?? 0) >= 0;
  if (wrapSmall) out.push("flex-wrap", "md:flex-nowrap");

  const justify: Record<string, string> = { CENTER: "justify-center", MAX: "justify-end", SPACE_BETWEEN: "justify-between" };
  if (justify[node.primaryAxisAlignItems]) out.push(justify[node.primaryAxisAlignItems]);
  const items: Record<string, string> = { MIN: "items-start", CENTER: "items-center", MAX: "items-end", BASELINE: "items-baseline" };
  out.push(items[node.counterAxisAlignItems] ?? "items-start");
  if (wrap && node.counterAxisAlignContent === "SPACE_BETWEEN") out.push("content-between");

  let negativeGap = 0;
  const gap = round(node.itemSpacing ?? 0);
  const spaceBetween = node.primaryAxisAlignItems === "SPACE_BETWEEN"; // Figma's "Auto" spacing ignores itemSpacing
  if (wrap) {
    const cross = round(node.counterAxisSpacing ?? gap);
    const main = spaceBetween ? 0 : Math.max(gap, 0);
    if (main === cross && main > 0) out.push(sp("gap", main));
    else {
      const [mainP, crossP] = mode === "HORIZONTAL" ? ["gap-x", "gap-y"] : ["gap-y", "gap-x"];
      if (main > 0) out.push(sp(mainP, main));
      if (cross > 0) out.push(sp(crossP, cross));
    }
  } else if (!spaceBetween) {
    if (gap >= 48 && wide) out.push(sp("gap", Math.max(24, toScale(gap / 2))), sp("md:gap", gap));
    else if (gap > 0) out.push(sp("gap", gap));
    else if (gap < 0) negativeGap = gap;
  }
  if (wrapSmall && (spaceBetween || gap <= 0)) out.push("gap-y-2"); // only shows once the row wraps

  const [t, r, b, l] = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map((v) => round(v ?? 0));
  if (t || r || b || l) {
    const small = (v: number, max: number, scale: number) => (v > max ? Math.max(max, toScale(v * scale)) : v);
    const [mt, mr, mb, ml] = wide ? [small(t, 40, 0.6), Math.min(r, 20), small(b, 40, 0.6), Math.min(l, 20)] : [t, r, b, l];
    if (mt === t && mr === r && mb === b && ml === l) out.push(...paddingClasses(t, r, b, l));
    else out.push(...paddingClasses(mt, mr, mb, ml), ...paddingClasses(t, r, b, l, "md:"));
  }
  return { cls: out.filter((c) => !/^(md:)?p[xy]?-0$/.test(c)), negativeGap };
}

const WEIGHTS: Record<number, string> = {
  100: "font-thin",
  200: "font-extralight",
  300: "font-light",
  400: "font-normal",
  500: "font-medium",
  600: "font-semibold",
  700: "font-bold",
  800: "font-extrabold",
  900: "font-black",
};

/** Generic family to fall back on while the font loads, or if it isn't available. */
function genericFamily(family: string): string {
  const f = family.toLowerCase();
  if (/mono|code|courier/.test(f)) return "monospace";
  if (/serif|garamond|georgia|times|playfair|merriweather|lora|baskerville|bodoni|caslon/.test(f) && !/sans/.test(f)) return "serif";
  return "sans-serif";
}

function textClasses(node: any, responsive: boolean): string[] {
  const s = node.style ?? {};
  const out: string[] = [];
  if (s.fontFamily) {
    const family = String(s.fontFamily).replace(/[^\w -]/g, "").trim();
    if (family) out.push(`font-['${family.replace(/ /g, "_")}',${genericFamily(family)}]`);
  }
  // Large headings shrink below md; line height then becomes a ratio so it scales with them.
  const shrink = responsive && s.fontSize >= 40;
  if (s.fontSize) {
    if (shrink) out.push(`text-[${px(Math.max(28, Math.round(s.fontSize * 0.6)))}]`, `md:text-[${px(s.fontSize)}]`);
    else out.push(`text-[${px(s.fontSize)}]`);
  }
  if (s.fontWeight) out.push(WEIGHTS[Math.round(s.fontWeight / 100) * 100] ?? "font-normal");
  if (s.lineHeightUnit === "INTRINSIC_%" || !s.lineHeightPx) out.push("leading-[normal]");
  else if (shrink) out.push(`leading-[${Math.round((s.lineHeightPx / s.fontSize) * 1000) / 1000}]`);
  else out.push(`leading-[${px(s.lineHeightPx)}]`);
  if (s.letterSpacing) out.push(`tracking-[${px(s.letterSpacing)}]`);
  const align: Record<string, string> = { CENTER: "text-center", RIGHT: "text-right", JUSTIFIED: "text-justify" };
  if (align[s.textAlignHorizontal]) out.push(align[s.textAlignHorizontal]);
  const cases: Record<string, string> = { UPPER: "uppercase", LOWER: "lowercase", TITLE: "capitalize" };
  if (cases[s.textCase]) out.push(cases[s.textCase]);
  if (s.textDecoration === "UNDERLINE") out.push("underline");
  if (s.textDecoration === "STRIKETHROUGH") out.push("line-through");
  if (s.italic) out.push("italic");
  if (s.textTruncation === "ENDING") out.push(s.maxLines > 1 ? `line-clamp-${s.maxLines}` : "truncate");
  out.push(...fillClasses(node, "text").cls);
  if (node.opacity != null && node.opacity < 1) out.push(`opacity-[${round(node.opacity)}]`);
  return out;
}

/** Escape text for an Astro template: HTML entities plus braces, which Astro treats as expressions. */
function escapeText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\{/g, "&#123;")
    .replace(/\}/g, "&#125;");
}

const escapeAttr = (v: string) => escapeText(v).replace(/"/g, "&quot;");
const safeComment = (v: string) => String(v).replace(/--/g, "–").replace(/[\r\n]+/g, " ").slice(0, 80);

const CONTAINERS = new Set(["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE", "GROUP", "SECTION"]);
const SHAPES = new Set(["RECTANGLE", "ELLIPSE", "VECTOR", "BOOLEAN_OPERATION", "STAR", "POLYGON", "LINE", "REGULAR_POLYGON"]);
const VECTORS = new Set(["VECTOR", "BOOLEAN_OPERATION", "STAR", "POLYGON", "REGULAR_POLYGON"]);

const hasImageFill = (node: any) => Array.isArray(node.fills) && node.fills.some((f: any) => f?.type === "IMAGE" && f.visible !== false);
const shown = (node: any) => node && node.visible !== false && !!node.absoluteBoundingBox;

/**
 * True for a layer that is best exported as one SVG: a vector shape, or a
 * frame or group made only of shapes, with at least one vector in it and no
 * text, images or auto layout anywhere inside, which is how icons and logos
 * are usually built. Anything with auto layout is laid out as markup instead.
 */
export function isIcon(node: any): boolean {
  if (!shown(node) || hasImageFill(node)) return false;
  if (VECTORS.has(node.type)) return true;
  if (!CONTAINERS.has(node.type)) return false;
  let vectors = 0;
  const ok = (n: any): boolean => {
    if (!shown(n)) return true;
    if (n !== node && hasImageFill(n)) return false;
    if (autoMode(n)) return false;
    if (VECTORS.has(n.type)) vectors++;
    else if (n.type === "TEXT" || !(SHAPES.has(n.type) || CONTAINERS.has(n.type))) return false;
    return (n.children ?? []).every(ok);
  };
  return (node.children ?? []).length > 0 && ok(node) && vectors > 0;
}

/** Lowercase file name from a layer name. */
export function slugFrom(name: string, fallback: string): string {
  const s = String(name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return s && !/^(rectangle|frame|group|vector|image|ellipse|union|subtract|layer)(-\d+)?$/.test(s) ? s : fallback;
}

/** Image fills and icons the layout output would use, to fetch before generating. */
export function collectAssets(roots: any[], limits = { images: 60, vectors: 150 }) {
  const images = new Map<string, string>(); // imageRef → layer name
  const vectors = new Map<string, string>(); // node id → layer name
  let count = 0;
  const walk = (node: any, isRoot: boolean) => {
    if (!shown(node) || node.isMask || ++count > MAX_NODES) return;
    if (!isRoot && isIcon(node)) {
      if (vectors.size < limits.vectors) vectors.set(node.id, node.name);
      return;
    }
    const paint = topPaint(node.fills);
    if (paint?.type === "IMAGE" && paint.imageRef && !images.has(paint.imageRef) && images.size < limits.images) {
      images.set(paint.imageRef, node.name);
    }
    for (const c of node.children ?? []) walk(c, false);
  };
  roots.forEach((r) => walk(r, true));
  return { images, vectors };
}

const VOID = new Set(["img"]);

class Builder {
  count = 0;
  truncated = false;
  private opts: LayoutOptions;
  private responsive: boolean;
  constructor(opts: LayoutOptions) {
    this.opts = opts;
    this.responsive = opts.responsive !== false;
  }

  build(node: any, ctx: Ctx): El | null {
    if (!node || node.visible === false || node.isMask) return null;
    const box: Box | undefined = node.absoluteBoundingBox;
    if (!box) return null;
    if (++this.count > MAX_NODES || ctx.depth > MAX_DEPTH) {
      this.truncated = true;
      return null;
    }

    const vector = ctx.isRoot ? undefined : this.opts.assets?.vectors.get(node.id);
    const fill = fillClasses(node, "bg", this.opts.assets);
    const kids = (node.children ?? []).filter(shown);
    // A layer whose image fill has a file, and nothing drawn on top of it, becomes an <img>.
    const asImg = !vector && !ctx.isRoot && !!fill.src && (node.type === "RECTANGLE" || node.type === "ELLIPSE" || (CONTAINERS.has(node.type) && !kids.length));

    const placement = isAbsoluteChild(node, ctx)
      ? absoluteClasses(node, ctx.parent, box)
      : flowSizeClasses(node, ctx, box, { responsive: this.responsive, media: asImg });
    let el: El | null = null;

    if (vector) {
      el = vector.svg
        ? { tag: "svg", svg: vector.svg, cls: placement, attrs: { "aria-hidden": "true" } }
        : { tag: "img", cls: placement, attrs: { src: vector.src!, alt: "", loading: "lazy" } };
    } else if (asImg) {
      const cls = [...placement, fill.fit!, ...decorationClasses(node)];
      if (node.type === "ELLIPSE") cls.push("rounded-full");
      el = { tag: "img", cls, attrs: { src: fill.src!, alt: escapeAttr(node.name ?? ""), loading: "lazy", decoding: "async" } };
    } else if (node.type === "TEXT") {
      const size = node.style?.fontSize ?? 16;
      const tag = size >= 32 ? "h2" : size >= 24 ? "h3" : "p";
      const html = escapeText(String(node.characters ?? "")).replace(/\n/g, "<br />");
      el = { tag, cls: [...placement, ...textClasses(node, this.responsive)], html };
    } else if (CONTAINERS.has(node.type)) {
      el = this.container(node, ctx, box, placement, fill, kids);
    } else if (SHAPES.has(node.type)) {
      el = this.shape(node, placement, box, fill);
    }

    if (el && this.opts.debugIds) el.attrs = { ...el.attrs, "data-fid": node.id };
    return el;
  }

  container(node: any, ctx: Ctx, box: Box, placement: string[], fill: ReturnType<typeof fillClasses>, kids: any[]): El {
    const mode = autoMode(node);
    const cls = [...placement];
    let negativeGap = 0;
    const stack = this.responsive && !!mode && shouldStack(node, kids, box);

    if (mode) {
      const flex = flexClasses(node, mode, box, this.responsive, stack);
      cls.push(...flex.cls);
      negativeGap = flex.negativeGap;
    }

    const hasPlacedKids = kids.some((c) => !mode || c.layoutPositioning === "ABSOLUTE");
    if (hasPlacedKids && !cls.includes("absolute") && !cls.includes("relative")) cls.push("relative");
    // Children placed by offsets don't give their parent a size, so make sure it has one.
    if (!mode && kids.length && !ctx.isRoot && !cls.includes("absolute")) {
      if (!cls.some((c) => c.startsWith("h-")) && !cls.includes("min-h-0")) cls.push(sp("min-h", box.height));
      if (!cls.some((c) => c.startsWith("w-")) && !cls.includes("min-w-0")) cls.push(sp("min-w", box.width));
    }

    cls.push(...fill.cls, ...decorationClasses(node));

    const children: El[] = [];
    let flowIndex = 0;
    for (const child of kids) {
      const childCtx: Ctx = { parent: node, parentMode: mode, parentStacked: stack, isRoot: false, depth: ctx.depth + 1 };
      const built = this.build(child, childCtx);
      if (!built) continue;
      const inFlow = mode && child.layoutPositioning !== "ABSOLUTE";
      if (inFlow && negativeGap < 0 && flowIndex > 0) built.cls.push(sp(mode === "HORIZONTAL" ? "ml" : "mt", negativeGap));
      if (inFlow) flowIndex++;
      children.push(built);
    }
    if (this.truncated && ctx.isRoot) children.push({ tag: "", cls: [], comment: "Figstro: some layers were left out to keep this file a reasonable size" });

    const placeholder = fill.isImage && !fill.src;
    return {
      tag: ctx.isRoot ? "section" : "div",
      cls,
      attrs: fill.isImage ? { role: "img", "aria-label": escapeAttr(node.name ?? "Image") } : undefined,
      comment: placeholder ? `Image fill "${safeComment(node.name)}": add a background image here` : undefined,
      children,
    };
  }

  shape(node: any, placement: string[], box: Box, fill: ReturnType<typeof fillClasses>): El {
    const cls = [...placement];
    if (node.type === "LINE") {
      const stroke = topPaint(node.strokes);
      const w = node.strokeWeight ?? 1;
      if (!cls.some((c) => c.startsWith("h-"))) cls.push(sp("h", w));
      if (stroke?.type === "SOLID") cls.push(`bg-[${toHex(stroke.color, stroke.opacity ?? 1)}]`);
      return { tag: "div", cls, attrs: { "aria-hidden": "true" } };
    }
    cls.push(...fill.cls, ...decorationClasses(node));
    if (node.type === "ELLIPSE") cls.push("rounded-full");
    const isVector = node.type !== "RECTANGLE" && node.type !== "ELLIPSE";
    return {
      tag: "div",
      cls,
      attrs: fill.isImage ? { role: "img", "aria-label": escapeAttr(node.name ?? "Image") } : { "aria-hidden": "true" },
      comment: fill.isImage
        ? `Image "${safeComment(node.name)}": replace with <img> or a background image`
        : isVector
          ? `Vector "${safeComment(node.name)}" (${round(box.width)}×${round(box.height)}): export it from Figma as SVG`
          : undefined,
    };
  }
}

function render(el: El, indent: string): string {
  const lines: string[] = [];
  if (el.comment) lines.push(`${indent}<!-- ${el.comment} -->`);
  if (!el.tag) return lines.join("\n");

  const cls = [...new Set(el.cls.filter(Boolean))].join(" ");
  const attrs = [cls ? `class="${cls}"` : "", ...Object.entries(el.attrs ?? {}).map(([k, v]) => `${k}="${v}"`)].filter(Boolean).join(" ");

  if (el.svg) {
    // Our attributes replace the SVG's own size; its viewBox keeps the drawing in proportion.
    const svg = el.svg.replace(/^<svg\b([^>]*)>/, (_m, rest: string) => `<svg ${attrs}${rest.replace(/\s(width|height|class)="[^"]*"/g, "")}>`);
    lines.push(...svg.split("\n").map((l) => indent + l));
    return lines.join("\n");
  }

  const open = `<${el.tag}${attrs ? " " + attrs : ""}${VOID.has(el.tag) ? " /" : ""}>`;
  if (VOID.has(el.tag)) {
    lines.push(`${indent}${open}`);
  } else if (el.html != null) {
    lines.push(`${indent}${open}${el.html}</${el.tag}>`);
  } else if (!el.children?.length) {
    lines.push(`${indent}${open}</${el.tag}>`);
  } else {
    lines.push(`${indent}${open}`);
    for (const c of el.children) lines.push(render(c, indent + "  "));
    lines.push(`${indent}</${el.tag}>`);
  }
  return lines.join("\n");
}

/** Markup for one top-level frame, mirroring its layer structure. */
export function frameToMarkup(frame: any, opts: LayoutOptions = {}): string {
  const builder = new Builder(opts);
  const el = builder.build(frame, { parent: null, parentMode: null, parentStacked: false, isRoot: true, depth: 0 });
  return el ? render(el, "") : "<section></section>";
}

/** A complete .astro component for one top-level frame. */
export function layoutComponent(frame: any, opts: LayoutOptions = {}): string {
  const name = safeComment(frame.name ?? "Frame");
  const notes = [
    `// Generated by Figstro from the Figma frame "${name}".`,
    "// Mirrors Figma's auto layout: flex direction, gap, padding, alignment and",
    "// Fill / Hug / Fixed sizing. Off-scale values use exact arbitrary classes.",
  ];
  if (opts.responsive !== false) {
    notes.push(
      autoMode(frame)
        ? "// Matches the design from the md breakpoint (768px) up and adapts below it."
        : "// This frame has no auto layout, so its layers keep fixed positions and\n// won't adapt to small screens. Add auto layout in Figma for a fluid result."
    );
  }
  const fonts = describeFonts(collectFonts([frame]));
  if (fonts) notes.push(`// Fonts: ${fonts}. The generated index page loads them.`);
  return `---
${notes.join("\n")}
---

${frameToMarkup(frame, opts)}
`;
}

/** PascalCase component name from a Figma layer name. */
export function componentNameFrom(name: string, fallback = "Section"): string {
  const words = String(name ?? "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let out = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  if (!out) out = fallback;
  if (/^[0-9]/.test(out)) out = `Frame${out}`;
  return out.slice(0, 60);
}
