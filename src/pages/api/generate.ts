import type { APIRoute } from "astro";

const SITE_ORIGIN = "https://figstro.netlify.app";

const corsHeaders = (contentType = "application/json") => ({
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
  "Content-Type": contentType,
});

export const OPTIONS: APIRoute = async () => new Response(null, { status: 204, headers: corsHeaders() });

const componentCounters: Record<string, number> = {};

const getUniqueName = (base: string) => {
  componentCounters[base] = (componentCounters[base] || 0) + 1;
  return componentCounters[base] > 1 ? `${base}${componentCounters[base]}` : base;
};

const generateAstroCode = (type: string, name: string, texts: string[], color?: string, spacing?: any) => {
  const title = texts[0] || name;
  const description = texts.slice(1).join(" ") || `This is a ${type.toLowerCase()} section.`;

  const padding = [
    spacing?.paddingTop ? `pt-[${spacing.paddingTop}px]` : "",
    spacing?.paddingBottom ? `pb-[${spacing.paddingBottom}px]` : "",
    spacing?.paddingLeft ? `pl-[${spacing.paddingLeft}px]` : "",
    spacing?.paddingRight ? `pr-[${spacing.paddingRight}px]` : "",
  ].filter(Boolean).join(" ");

  const bg = color ? `style="background-color:${color}"` : "";

  switch (type) {
    case "Navbar":
      const navLinks = texts.slice(1, 5);
      return `---
const { title="${title}" } = Astro.props;
---
<nav id="${name.toLowerCase()}" class="sticky top-0 z-50 bg-white shadow-md p-4 flex justify-between" ${bg}><h1>{title}</h1><ul class="flex space-x-4">${navLinks.map(l => `<li>${l}</li>`).join('')}</ul></nav>`;
    case "Hero":
      const subtitle = texts[1] || "Transform your ideas into reality";
      const cta = texts[2] || "Get Started";
      return `---
const { title="${title}", subtitle="${subtitle}", cta="${cta}" } = Astro.props;
---
<section id="${name.toLowerCase()}" class="relative py-20 text-center text-white" ${bg}>
  <h1 class="text-4xl font-bold">{title}</h1>
  <p class="mt-4">{subtitle}</p>
  <button class="mt-6 px-6 py-3 bg-white text-blue-600 rounded">${cta}</button>
</section>`;
    case "Footer":
      return `---
const { title="${title}", year=new Date().getFullYear() } = Astro.props;
---
<footer id="${name.toLowerCase()}" class="text-white py-6 text-center" ${bg}><p>{title} &copy; {year}</p></footer>`;
    case "Button":
      const btnText = texts[0] || "Click Me";
      return `---
const { text="${btnText}" } = Astro.props;
---
<button id="${name.toLowerCase()}" class="px-6 py-3 rounded text-white" ${bg}>${btnText}</button>`;
    default:
      return `---
const { title="${title}", description="${description}" } = Astro.props;
---
<section id="${name.toLowerCase()}" class="py-12 ${padding}" ${bg}>
  <div class="container mx-auto px-4">
    <h2 class="text-3xl font-bold mb-4">{title}</h2>
    <p>{description}</p>
  </div>
</section>`;
  }
};

// POST
export const POST: APIRoute = async ({ request }) => {
  const headers = corsHeaders();

  try {
    Object.keys(componentCounters).forEach(k => (componentCounters[k] = 0));

    const body = await request.json();
    const { processedFrames, figmaURL, fileKey, metadata } = body;
    if (!processedFrames || !Array.isArray(processedFrames))
      return new Response(JSON.stringify({ success: false, message: "No processedFrames provided" }), { status: 400, headers });

    const sections: any[] = [];
    const mainTypesSeen = new Set<string>(); // Navbar, Hero, Footer

    for (const frame of processedFrames) {
      const { type, texts, name, color, spacing } = frame;
      if (!type) continue;

      // Only 1 of main structural types
      if (["Navbar", "Hero", "Footer"].includes(type) && mainTypesSeen.has(type)) continue;
      if (["Navbar", "Hero", "Footer"].includes(type)) mainTypesSeen.add(type);

      const uniqueName = getUniqueName(type);
      const code = generateAstroCode(type, uniqueName, texts, color, spacing);

      sections.push({ id: frame.id, originalName: name, componentName: uniqueName, componentType: type, texts, color, spacing, code });
    }

    const imports = sections.map(s => `import ${s.componentName} from './components/${s.componentName}.astro';`).join("\n");

    const navbar = sections.find(s => s.componentType === "Navbar");
    const hero = sections.find(s => s.componentType === "Hero");
    const footer = sections.find(s => s.componentType === "Footer");

    const contentSections = sections.filter(s => !["Navbar", "Hero", "Footer"].includes(s.componentType));

    const indexFile = `---\n${imports}\n---\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${metadata?.fileName || 'Generated from Figma'}</title><script src="https://cdn.tailwindcss.com"></script></head><body class="bg-gray-50 min-h-screen">${navbar ? `<${navbar.componentName} />` : ''}${hero ? `<${hero.componentName} />` : ''}<main>${contentSections.map(s => `<${s.componentName} />`).join('')}</main>${footer ? `<${footer.componentName} />` : ''}</body></html>`;

    return new Response(JSON.stringify({
      success: true,
      figmaURL,
      fileKey,
      metadata: { fileName: metadata?.fileName || "Generated Site" },
      totalComponents: sections.length,
      sections,
      indexFile,
      generationStats: { totalFrames: processedFrames.length, generatedComponents: sections.length }
    }), { status: 200, headers });

  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, message: err.message, stack: err.stack, timestamp: new Date().toISOString() }), { status: 500, headers });
  }
};
