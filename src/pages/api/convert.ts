import type { APIRoute } from "astro";
import { FigmaError, looksLikeFigmaToken, parseFigmaURL, readFigmaFile } from "@/lib/figma";
import { generateSite, type OutputMode } from "@/lib/generator";
import { fetchAssets } from "@/lib/assets";
import { collectFonts, resolveFonts } from "@/lib/fonts";
import { getOrCreateUserAccount } from "@/lib/appwrite";

// Light abuse guard: at most 30 conversions per user per 10 minutes.
// In memory, so it's per server instance. Each user's own Figma rate
// limits are the real ceiling, since they bring their own token.
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 30;
const recent = new Map<string, number[]>();

function rateLimited(userId: string): boolean {
  const now = Date.now();
  const hits = (recent.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) {
    recent.set(userId, hits);
    return true;
  }
  hits.push(now);
  recent.set(userId, hits);
  return false;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * POST { figmaURL, figmaToken, mode? } → generated components. Free for signed-in users.
 * mode "layout" (default) mirrors the Figma layers and auto layout; "templates" uses section templates.
 * The token is the user's own Figma personal access token. It is used for
 * this one request and is never stored or logged.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const { userId } = locals.auth();
  if (!userId) return json({ success: false, code: "unauthenticated", message: "Please sign in to convert designs." }, 401);

  let figmaURL = "";
  let figmaToken = "";
  let mode: OutputMode = "layout";
  try {
    const body = await request.json();
    figmaURL = String(body?.figmaURL ?? "").trim();
    figmaToken = String(body?.figmaToken ?? "").trim();
    if (body?.mode === "templates") mode = "templates";
  } catch {
    return json({ success: false, message: "Invalid request body." }, 400);
  }

  if (!looksLikeFigmaToken(figmaToken)) {
    return json({ success: false, code: "figma_token", message: "Add your Figma personal access token to convert files." }, 400);
  }

  const fileKey = parseFigmaURL(figmaURL);
  if (!fileKey) {
    return json({ success: false, message: "That isn't a Figma file link. It should look like https://www.figma.com/design/…" }, 400);
  }

  try {
    if (rateLimited(userId)) {
      return json({ success: false, message: "That's a lot of conversions in a short time. Take a breather and try again in a few minutes." }, 429);
    }
    await getOrCreateUserAccount(userId).catch((err) => console.error("Could not record user:", err?.message ?? err));

    const file = await readFigmaFile(fileKey, figmaToken);
    if (file.frames.length === 0) {
      return json({
        success: false,
        message: "No usable frames found. Figstro converts top-level frames that contain text, images or a fill.",
      }, 422);
    }

    // Layout output: real images and icons, and the fonts to load. Both are best effort and time-boxed.
    const roots = file.frames.map((f: any) => f.node);
    const [assets, fonts] =
      mode === "layout"
        ? await Promise.all([fetchAssets(fileKey, figmaToken, roots), resolveFonts(collectFonts(roots))])
        : [null, []];

    const { components, indexFile } = generateSite(file.frames, {
      fileName: file.fileName,
      figmaURL,
      mode,
      assets: assets?.plan,
      fonts,
    });
    if (components.length === 0) {
      return json({ success: false, message: "Couldn't generate any components from this file." }, 422);
    }

    return json({
      success: true,
      mode,
      fileName: file.fileName,
      figmaURL,
      totalFrames: file.totalFrames,
      skippedFrames: file.totalFrames - components.length,
      components,
      indexFile,
      assets: assets?.files ?? [],
      inlinedSvgs: assets?.inlinedSvgs ?? 0,
      fonts: fonts.map((f) => ({ family: f.family, styles: f.styles, google: !!f.href })),
      notes: assets?.notes ?? [],
    });
  } catch (err: any) {
    if (err instanceof FigmaError) return json({ success: false, code: err.code, message: err.message }, err.status);
    console.error("Convert failed:", err?.message ?? err); // never log the request body: it holds the token
    return json({ success: false, message: "Something went wrong on our side. Please try again." }, 500);
  }
};
