// Fetches real files for the layout output: image fills (original files,
// via Figma's image-fill endpoint) and vector icons (rendered as SVG). Small
// SVGs are inlined into the markup; everything else becomes a file under
// public/images/ that the browser downloads into the zip.
//
// Figma's file URLs are pre-signed and expire (images after about two weeks),
// so they're downloaded at conversion time, never linked from the code.
// Everything here is best effort, within a time budget: if Figma is slow or
// an export fails, that layer keeps a placeholder and the conversion goes on.

import { collectAssets, slugFrom, type AssetPlan } from "./layout";

export interface AssetFile {
  /** Path in the generated project, e.g. "public/images/hero.jpg". */
  path: string;
  /** Pre-signed Figma URL to download it from (expires). */
  url: string;
  kind: "image" | "svg";
}

export interface AssetResult {
  plan: AssetPlan;
  files: AssetFile[];
  /** Short notes for the user, e.g. layers that kept placeholders. */
  notes: string[];
  inlinedSvgs: number;
}

const API = "https://api.figma.com/v1";
const MAX_INLINE_SVG = 20_000; // bytes; larger SVGs become files
const MAX_SVG_READ = 400_000;
const CONCURRENCY = 8;

/** Hosts Figma serves file downloads from. Used by /api/asset too. */
export function isFigmaAssetURL(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
    return (
      u.hostname === "figma-alpha-api.s3.us-west-2.amazonaws.com" ||
      u.hostname === "figma-alpha.s3.us-west-2.amazonaws.com" ||
      /^[a-z0-9-]+\.figma\.com$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

async function pool<T>(items: T[], fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    })
  );
}

async function figmaJSON(path: string, token: string, signal: AbortSignal): Promise<any | null> {
  try {
    const res = await fetch(`${API}${path}`, { signal, headers: { "X-Figma-Token": token, "User-Agent": "Figstro-App/1.0" } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** File type from the first bytes (Figma image URLs carry no extension). */
async function sniffExtension(url: string, signal: AbortSignal): Promise<string> {
  try {
    const res = await fetch(url, { signal, headers: { Range: "bytes=0-15" } });
    if (!res.ok) return "png";
    const b = new Uint8Array(await res.arrayBuffer()).slice(0, 16);
    if (b[0] === 0xff && b[1] === 0xd8) return "jpg";
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "gif";
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "webp";
    return "png";
  } catch {
    return "png";
  }
}

async function readText(url: string, signal: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const text = await res.text();
    return text.length <= MAX_SVG_READ ? text : null;
  } catch {
    return null;
  }
}

let svgCounter = 0;

/**
 * Make an SVG safe and self-contained for inlining in an Astro template:
 * no scripts, event handlers, external references or foreign content; ids
 * prefixed so two inlined icons never clash; braces escaped, since Astro
 * would read them as expressions.
 */
export function sanitizeSvg(raw: string, prefix = `i${++svgCounter}`): string | null {
  let svg = raw.replace(/<\?xml[^>]*\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>]*>/gi, "").trim();
  if (!/^<svg[\s>]/.test(svg) || !/<\/svg>\s*$/.test(svg)) return null;
  svg = svg
    .replace(/<(script|foreignObject|style|iframe|object|embed|a)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|foreignObject|iframe|object|embed|image|use)\b[^>]*\/?>/gi, (m) =>
      // <use> pointing inside the SVG is fine; anything else goes.
      /^<use\b/i.test(m) && /\s(?:xlink:)?href="#[^"]*"/.test(m) && !/\s(?:xlink:)?href="(?!#)/.test(m) ? m : ""
    )
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(?:xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, "");
  // Prefix ids and their references.
  svg = svg
    .replace(/\sid="([^"]+)"/g, (_m, id) => ` id="${prefix}-${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_m, id) => `url(#${prefix}-${id})`)
    .replace(/(\s(?:xlink:)?href=")#([^"]+)"/g, (_m, a, id) => `${a}#${prefix}-${id}"`);
  return svg.replace(/\{/g, "&#123;").replace(/\}/g, "&#125;").replace(/\n{2,}/g, "\n");
}

/** Fetch images and icons for these frames. Never throws. */
export async function fetchAssets(fileKey: string, token: string, roots: any[], budgetMs = 5000): Promise<AssetResult> {
  const plan: AssetPlan = { images: new Map(), vectors: new Map() };
  const files: AssetFile[] = [];
  const notes: string[] = [];
  let inlinedSvgs = 0;
  const wanted = collectAssets(roots);
  if (!wanted.images.size && !wanted.vectors.size) return { plan, files, notes, inlinedSvgs };

  const signal = AbortSignal.timeout(budgetMs);
  const used = new Set<string>();
  const unique = (base: string) => {
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base}-${n}`;
    used.add(name);
    return name;
  };

  const vectorIds = [...wanted.vectors.keys()];
  const batches: string[][] = [];
  for (let i = 0; i < vectorIds.length; i += 50) batches.push(vectorIds.slice(i, i + 50));

  const [fills, ...renders] = await Promise.all([
    wanted.images.size ? figmaJSON(`/files/${fileKey}/images`, token, signal) : null,
    ...batches.map((ids) =>
      figmaJSON(
        `/images/${fileKey}?ids=${encodeURIComponent(ids.join(","))}&format=svg&svg_include_id=false&svg_simplify_stroke=true&use_absolute_bounds=true`,
        token,
        signal
      )
    ),
  ]);

  // Image fills: original files, named after the first layer that uses each.
  const fillURLs: Record<string, string | null> = fills?.meta?.images ?? {};
  const imageJobs = [...wanted.images].filter(([ref]) => fillURLs[ref] && isFigmaAssetURL(fillURLs[ref]!));
  await pool(imageJobs, async ([ref, layer]) => {
    const url = fillURLs[ref]!;
    const ext = await sniffExtension(url, signal);
    const name = unique(slugFrom(layer, "image"));
    plan.images.set(ref, `/images/${name}.${ext}`);
    files.push({ path: `public/images/${name}.${ext}`, url, kind: "image" });
  });
  const missingImages = wanted.images.size - plan.images.size;
  if (missingImages > 0) notes.push(`${missingImages} image fill${missingImages === 1 ? "" : "s"} couldn't be fetched and kept a placeholder.`);

  // Icons: inline small SVGs, save the rest as files.
  const svgURLs: Record<string, string | null> = Object.assign({}, ...renders.map((r) => r?.images ?? {}));
  const vectorJobs = vectorIds.filter((id) => svgURLs[id] && isFigmaAssetURL(svgURLs[id]!));
  await pool(vectorJobs, async (id) => {
    const url = svgURLs[id]!;
    const text = signal.aborted ? null : await readText(url, signal);
    const clean = text ? sanitizeSvg(text) : null;
    if (clean && clean.length <= MAX_INLINE_SVG) {
      plan.vectors.set(id, { svg: clean });
      inlinedSvgs++;
    } else {
      const name = unique(slugFrom(wanted.vectors.get(id)!, "icon"));
      plan.vectors.set(id, { src: `/images/${name}.svg` });
      files.push({ path: `public/images/${name}.svg`, url, kind: "svg" });
    }
  });
  const missingVectors = wanted.vectors.size - plan.vectors.size;
  if (missingVectors > 0) notes.push(`${missingVectors} vector layer${missingVectors === 1 ? "" : "s"} couldn't be exported and kept a placeholder.`);

  files.sort((a, b) => a.path.localeCompare(b.path));
  return { plan, files, notes, inlinedSvgs };
}
