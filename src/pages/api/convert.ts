import type { APIRoute } from "astro";
import { FigmaError, parseFigmaURL, readFigmaFile } from "@/lib/figma";
import { generateSite } from "@/lib/generator";
import { getOrCreateUserAccount, spendCredit } from "@/lib/appwrite";

const FIGMA_TOKEN = import.meta.env.FIGMA_ACCESS_TOKEN;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * POST { figmaURL } → generated components.
 * One credit is taken only after the conversion succeeds, so a bad link
 * or a Figma outage never costs the user anything.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const { userId } = locals.auth();
  if (!userId) return json({ success: false, code: "unauthenticated", message: "Please sign in to convert designs." }, 401);

  let figmaURL = "";
  try {
    const body = await request.json();
    figmaURL = String(body?.figmaURL ?? "").trim();
  } catch {
    return json({ success: false, message: "Invalid request body." }, 400);
  }

  const fileKey = parseFigmaURL(figmaURL);
  if (!fileKey) {
    return json({ success: false, message: "That isn't a Figma file link. It should look like https://www.figma.com/design/…" }, 400);
  }

  try {
    const account = await getOrCreateUserAccount(userId);
    if (account.credits <= 0) {
      return json({ success: false, code: "no_credits", message: "You're out of credits.", credits: 0 }, 402);
    }

    if (!FIGMA_TOKEN) throw new Error("FIGMA_ACCESS_TOKEN is not configured");
    const file = await readFigmaFile(fileKey, FIGMA_TOKEN);
    if (file.frames.length === 0) {
      return json({
        success: false,
        message: "No usable frames found. Figstro converts top-level frames that contain text, images or a fill.",
      }, 422);
    }

    const { components, indexFile } = generateSite(file.frames, { fileName: file.fileName, figmaURL });
    if (components.length === 0) {
      return json({ success: false, message: "Couldn't generate any components from this file." }, 422);
    }

    const credits = await spendCredit(userId);
    if (credits === null) {
      return json({ success: false, code: "no_credits", message: "You're out of credits.", credits: 0 }, 402);
    }

    return json({
      success: true,
      credits,
      fileName: file.fileName,
      figmaURL,
      totalFrames: file.totalFrames,
      skippedFrames: file.totalFrames - components.length,
      components,
      indexFile,
    });
  } catch (err: any) {
    if (err instanceof FigmaError) return json({ success: false, message: err.message }, err.status);
    console.error("Convert failed:", err);
    return json({ success: false, message: "Something went wrong on our side. No credit was used — please try again." }, 500);
  }
};
