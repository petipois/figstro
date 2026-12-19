// Structural output: walks a Figma frame tree and mirrors it as markup.
// Auto layout maps onto flexbox (direction, gap, padding, alignment, wrap,
// Fill / Hug / Fixed sizing); frames without auto layout and absolutely
// positioned layers are placed with their offsets and constraints.
// Values sitting on Tailwind's default scale use scale classes (p-4),
// everything else uses exact arbitrary values (p-[18px]), which behave the
// same in Tailwind v3 and v4.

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
  children?: El[];
}

interface Ctx {
  parent: any | null;
  parentMode: Mode | null; // auto-layout direction of the parent, null if none
  isRoot: boolean;
  depth: number;
}

export interface LayoutOptions {
  /** Adds data-fid="<figma node id>" to every element (used by tests). */
  debugIds?: boolean;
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

/** Background classes. Returns isImage when the top fill is an image. */
function fillClasses(node: any, prefix = "bg"): { cls: string[]; isImage: boolean } {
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
  if (paint.type === "IMAGE") return { cls: ["bg-gray-200", "bg-cover", "bg-center"], isImage: true };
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

/** Width/height classes for a child of an auto-layout parent (or the root). */
function flowSizeClasses(node: any, ctx: Ctx, box: Box): string[] {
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

  for (const axis of ["h", "v"] as Axis[]) {
    const s = sizing(node, axis, ctx.parentMode);
    const primary = !!ctx.parentMode && isPrimary(axis, ctx.parentMode);
    const length = axis === "h" ? box.width : box.height;
    if (s === "FILL") {
      out.push(...(primary ? ["flex-1", "basis-0", axis === "h" ? "min-w-0" : "min-h-0"] : ["self-stretch"]));
    } else if (s === "FIXED") {
      if (isText && axis === "v") continue; // let text set its own height
      out.push(sp(axis === "h" ? "w" : "h", length));
      if (primary) out.push("shrink-0");
    } else {
      if (primary) out.push("shrink-0");
      if (isText && axis === "h") out.push("whitespace-nowrap");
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

function flexClasses(node: any, mode: Mode): { cls: string[]; negativeGap: number } {
  const out = ["flex", mode === "HORIZONTAL" ? "flex-row" : "flex-col"];
  const wrap = node.layoutWrap === "WRAP";
  if (wrap) out.push("flex-wrap");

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
    if (gap > 0) out.push(sp("gap", gap));
    else if (gap < 0) negativeGap = gap;
  }

  const [t, r, b, l] = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map((v) => round(v ?? 0));
  if (t || r || b || l) {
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
  }
  return { cls: out.filter((c) => !/^p[xy]?-0$/.test(c)), negativeGap };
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

function textClasses(node: any): string[] {
  const s = node.style ?? {};
  const out: string[] = [];
  if (s.fontFamily) out.push(`font-['${String(s.fontFamily).replace(/[^\w -]/g, "").replace(/ /g, "_")}']`);
  if (s.fontSize) out.push(`text-[${px(s.fontSize)}]`);
  if (s.fontWeight) out.push(WEIGHTS[Math.round(s.fontWeight / 100) * 100] ?? "font-normal");
  if (s.lineHeightUnit === "INTRINSIC_%" || !s.lineHeightPx) out.push("leading-[normal]");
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

class Builder {
  count = 0;
  truncated = false;
  private opts: LayoutOptions;
  constructor(opts: LayoutOptions) {
    this.opts = opts;
  }

  build(node: any, ctx: Ctx): El | null {
    if (!node || node.visible === false || node.isMask) return null;
    const box: Box | undefined = node.absoluteBoundingBox;
    if (!box) return null;
    if (++this.count > MAX_NODES || ctx.depth > MAX_DEPTH) {
      this.truncated = true;
      return null;
    }

    const placement = isAbsoluteChild(node, ctx) ? absoluteClasses(node, ctx.parent, box) : flowSizeClasses(node, ctx, box);
    let el: El | null = null;

    if (node.type === "TEXT") {
      const size = node.style?.fontSize ?? 16;
      const tag = size >= 32 ? "h2" : size >= 24 ? "h3" : "p";
      const html = escapeText(String(node.characters ?? "")).replace(/\n/g, "<br />");
      el = { tag, cls: [...placement, ...textClasses(node)], html };
    } else if (CONTAINERS.has(node.type)) {
      el = this.container(node, ctx, box, placement);
    } else if (SHAPES.has(node.type)) {
      el = this.shape(node, placement, box);
    }

    if (el && this.opts.debugIds) el.attrs = { ...el.attrs, "data-fid": node.id };
    return el;
  }

  container(node: any, ctx: Ctx, box: Box, placement: string[]): El {
    const mode = autoMode(node);
    const fill = fillClasses(node);
    const cls = [...placement];
    let negativeGap = 0;

    if (mode) {
      const flex = flexClasses(node, mode);
      cls.push(...flex.cls);
      negativeGap = flex.negativeGap;
    }

    const kids: any[] = (node.children ?? []).filter((c: any) => c.visible !== false && c.absoluteBoundingBox);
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
      const childCtx: Ctx = { parent: node, parentMode: mode, isRoot: false, depth: ctx.depth + 1 };
      const built = this.build(child, childCtx);
      if (!built) continue;
      const inFlow = mode && child.layoutPositioning !== "ABSOLUTE";
      if (inFlow && negativeGap < 0 && flowIndex > 0) built.cls.push(sp(mode === "HORIZONTAL" ? "ml" : "mt", negativeGap));
      if (inFlow) flowIndex++;
      children.push(built);
    }
    if (this.truncated && ctx.isRoot) children.push({ tag: "", cls: [], comment: "Figstro: some layers were left out to keep this file a reasonable size" });

    return {
      tag: ctx.isRoot ? "section" : "div",
      cls,
      attrs: fill.isImage ? { role: "img", "aria-label": escapeAttr(node.name ?? "Image") } : undefined,
      comment: fill.isImage ? `Image fill "${safeComment(node.name)}": add a background image here` : undefined,
      children,
    };
  }

  shape(node: any, placement: string[], box: Box): El {
    const cls = [...placement];
    if (node.type === "LINE") {
      const stroke = topPaint(node.strokes);
      const w = node.strokeWeight ?? 1;
      if (!cls.some((c) => c.startsWith("h-"))) cls.push(sp("h", w));
      if (stroke?.type === "SOLID") cls.push(`bg-[${toHex(stroke.color, stroke.opacity ?? 1)}]`);
      return { tag: "div", cls, attrs: { "aria-hidden": "true" } };
    }
    const fill = fillClasses(node);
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
  const open = `<${el.tag}${attrs ? " " + attrs : ""}>`;

  if (el.html != null) {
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
  const el = builder.build(frame, { parent: null, parentMode: null, isRoot: true, depth: 0 });
  return el ? render(el, "") : "<section></section>";
}

/** A complete .astro component for one top-level frame. */
export function layoutComponent(frame: any, opts: LayoutOptions = {}): string {
  const name = safeComment(frame.name ?? "Frame");
  return `---
// Generated by Figstro from the Figma frame "${name}".
// Mirrors Figma's auto layout: flex direction, gap, padding, alignment and
// Fill / Hug / Fixed sizing. Off-scale values use exact arbitrary classes.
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
