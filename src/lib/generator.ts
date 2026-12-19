// Turns frame descriptions from ./figma into Astro component source.
// Two outputs: "layout" mirrors the Figma layer tree and auto layout (./layout),
// "templates" fills a clean, prop-driven section template per frame.

import { componentNameFrom, layoutComponent, type AssetPlan } from "./layout";
import { fontHead, type ResolvedFont } from "./fonts";

export type OutputMode = "layout" | "templates";

const generateTailwindSpacing = (spacing: any) => {
  const classes: string[] = [];
  
  if (spacing?.paddingTop > 0) classes.push(`pt-${Math.ceil(spacing.paddingTop / 4)}`);
  if (spacing?.paddingBottom > 0) classes.push(`pb-${Math.ceil(spacing.paddingBottom / 4)}`);
  if (spacing?.paddingLeft > 0) classes.push(`pl-${Math.ceil(spacing.paddingLeft / 4)}`);
  if (spacing?.paddingRight > 0) classes.push(`pr-${Math.ceil(spacing.paddingRight / 4)}`);
  
  return classes.join(" ");
};

// Escapes text for use inside a double-quoted JS string in the frontmatter.
const sanitizeText = (text: string) =>
  String(text)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]+/g, " ")
    .replace(/`/g, "'")
    .trim();

// Relative luminance check: true when white text reads better than black.
const isDark = (color?: string | null): boolean => {
  if (!color) return false;
  let r = 255, g = 255, b = 255;
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  const rgb = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    r = n >> 16; g = (n >> 8) & 255; b = n & 255;
  } else if (rgb) {
    [r, g, b] = [rgb[1], rgb[2], rgb[3]].map(Number);
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
};

const generateAstroCode = (type: string, name: string, texts: string[], color?: string | null, spacing?: any, dimensions?: any) => {
  const title = texts[0] ? sanitizeText(texts[0]) : name;
  const description = sanitizeText(texts.slice(1).join(" ")) || `This is a ${type.toLowerCase()} section.`;
  const paddingClasses = generateTailwindSpacing(spacing);
  const bgStyle = color ? `style="background-color: ${color};"` : "";
  
  // Determine if content should be light text on dark background
  const isDarkBackground = isDark(color);
  const textColorClass = isDarkBackground ? "text-white" : "text-gray-900";

  switch (type) {
    case "Navbar":
      const navLinks = texts.slice(1, 6).map(text => sanitizeText(text));
      return `---
interface Props {
  title?: string;
  links?: string[];
}

const { title = "${title}", links = [${navLinks.map(l => `"${l}"`).join(", ")}] } = Astro.props;
---

<nav id="${name.toLowerCase()}" class="sticky top-0 z-50 bg-white shadow-lg ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4">
    <div class="flex justify-between items-center py-4">
      <div class="flex items-center">
        <h1 class="text-2xl font-bold ${textColorClass}">{title}</h1>
      </div>
      <ul class="hidden md:flex space-x-8">
        {links.map((link) => (
          <li><a href="#" class="hover:text-blue-600 transition-colors ${textColorClass}">{link}</a></li>
        ))}
      </ul>
      <button class="md:hidden ${textColorClass}">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path>
        </svg>
      </button>
    </div>
  </div>
</nav>`;

    case "Hero":
    case "Banner":
      const subtitle = texts[1] ? sanitizeText(texts[1]) : "Transform your ideas into reality with our innovative solutions";
      const ctaText = texts[2] ? sanitizeText(texts[2]) : "Get Started Today";
      return `---
interface Props {
  title?: string;
  subtitle?: string;
  ctaText?: string;
  backgroundImage?: string;
}

const { 
  title = "${title}", 
  subtitle = "${subtitle}", 
  ctaText = "${ctaText}",
  backgroundImage 
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="relative py-20 px-4 text-center ${paddingClasses}" ${bgStyle}>
  {backgroundImage && (
    <div class="absolute inset-0 bg-cover bg-center opacity-20" style={\`background-image: url(\${backgroundImage})\`}></div>
  )}
  <div class="relative z-10 container mx-auto max-w-4xl">
    <h1 class="text-4xl md:text-6xl font-bold mb-6 ${textColorClass}">{title}</h1>
    <p class="text-xl mb-8 ${isDarkBackground ? 'text-gray-200' : 'text-gray-600'} max-w-2xl mx-auto">{subtitle}</p>
    <button class="inline-block px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors shadow-lg hover:shadow-xl transform hover:scale-105">
      {ctaText}
    </button>
  </div>
</section>`;

    case "Footer":
      const companyName = texts[0] ? sanitizeText(texts[0]) : "Company Name";
      const footerLinks = texts.slice(1, 5).map(text => sanitizeText(text));
      return `---
interface Props {
  companyName?: string;
  links?: string[];
  year?: number;
}

const { 
  companyName = "${companyName}", 
  links = [${footerLinks.map(l => `"${l}"`).join(", ")}],
  year = new Date().getFullYear() 
} = Astro.props;
---

<footer id="${name.toLowerCase()}" class="bg-gray-900 text-white py-12 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4">
    <div class="grid md:grid-cols-4 gap-8">
      <div class="md:col-span-2">
        <h3 class="text-2xl font-bold mb-4">{companyName}</h3>
        <p class="text-gray-400 mb-4">Building amazing experiences for the web.</p>
      </div>
      <div>
        <h4 class="font-semibold mb-4">Quick Links</h4>
        <ul class="space-y-2">
          {links.map((link) => (
            <li><a href="#" class="text-gray-400 hover:text-white transition-colors">{link}</a></li>
          ))}
        </ul>
      </div>
      <div>
        <h4 class="font-semibold mb-4">Connect</h4>
        <div class="flex space-x-4">
          <a href="#" class="text-gray-400 hover:text-white transition-colors">Twitter</a>
          <a href="#" class="text-gray-400 hover:text-white transition-colors">LinkedIn</a>
        </div>
      </div>
    </div>
    <div class="border-t border-gray-800 mt-8 pt-8 text-center text-gray-400">
      <p>&copy; {year} {companyName}. All rights reserved.</p>
    </div>
  </div>
</footer>`;

    case "Button":
    case "CTA":
      const buttonText = texts[0] ? sanitizeText(texts[0]) : "Click Me";
      const buttonSize = dimensions?.width > 200 ? "large" : dimensions?.width < 100 ? "small" : "medium";
      const sizeClasses: Record<string, string> = {
        small: "px-4 py-2 text-sm",
        medium: "px-6 py-3",
        large: "px-8 py-4 text-lg"
      };
      
      return `---
interface Props {
  text?: string;
  variant?: 'primary' | 'secondary' | 'outline';
  size?: 'small' | 'medium' | 'large';
  href?: string;
}

const { 
  text = "${buttonText}", 
  variant = "primary",
  size = "${buttonSize}",
  href 
} = Astro.props;

const baseClasses = "${sizeClasses[buttonSize]} font-semibold rounded-lg transition-all duration-200 transform hover:scale-105";
const variants = {
  primary: "bg-blue-600 hover:bg-blue-700 text-white shadow-lg hover:shadow-xl",
  secondary: "bg-gray-600 hover:bg-gray-700 text-white shadow-lg hover:shadow-xl", 
  outline: "border-2 border-blue-600 text-blue-600 hover:bg-blue-600 hover:text-white"
};
const buttonClass = \`\${baseClasses} \${variants[variant]}\`;
---

{href ? (
  <a id="${name.toLowerCase()}" href={href} class={buttonClass} ${bgStyle && !color?.includes('#') ? bgStyle : ''}>
    {text}
  </a>
) : (
  <button id="${name.toLowerCase()}" class={buttonClass} ${bgStyle && !color?.includes('#') ? bgStyle : ''}>
    {text}
  </button>
)}`;

    case "Testimonial":
      const quote = texts[0] ? sanitizeText(texts[0]) : "This product has transformed our business completely.";
      const author = texts[1] ? sanitizeText(texts[1]) : "John Doe";
      const role = texts[2] ? sanitizeText(texts[2]) : "CEO, Company";
      return `---
interface Props {
  quote?: string;
  author?: string;
  role?: string;
  avatar?: string;
}

const { 
  quote = "${quote}", 
  author = "${author}", 
  role = "${role}",
  avatar 
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="py-16 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4 max-w-4xl text-center">
    <div class="bg-white rounded-lg shadow-xl p-8 ${textColorClass}">
      <svg class="w-12 h-12 mx-auto mb-6 text-blue-500" fill="currentColor" viewBox="0 0 24 24">
        <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h4v10h-10z"/>
      </svg>
      <blockquote class="text-xl italic mb-6 text-gray-700">"{quote}"</blockquote>
      <div class="flex items-center justify-center">
        {avatar && <img src={avatar} alt={author} class="w-12 h-12 rounded-full mr-4" />}
        <div>
          <cite class="font-semibold text-gray-900">{author}</cite>
          <p class="text-gray-600 text-sm">{role}</p>
        </div>
      </div>
    </div>
  </div>
</section>`;

    case "Gallery":
      return `---
interface Props {
  title?: string;
  images?: string[];
}

const { 
  title = "${title}",
  images = []
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="py-16 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4">
    <h2 class="text-3xl font-bold text-center mb-12 ${textColorClass}">{title}</h2>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
      {images.map((image, index) => (
        <div class="group overflow-hidden rounded-lg shadow-lg hover:shadow-xl transition-shadow">
          <img 
            src={image} 
            alt={\`Gallery image \${index + 1}\`}
            class="w-full h-64 object-cover group-hover:scale-110 transition-transform duration-300"
          />
        </div>
      ))}
    </div>
  </div>
</section>`;

    case "Blog":
    case "Article":
      const blogTitle = texts[0] ? sanitizeText(texts[0]) : "Latest News & Updates";
      const excerpt = texts[1] ? sanitizeText(texts[1]) : "Stay updated with our latest articles and insights.";
      return `---
interface Props {
  title?: string;
  excerpt?: string;
  posts?: Array<{title: string, excerpt: string, date: string, image?: string}>;
}

const { 
  title = "${blogTitle}",
  excerpt = "${excerpt}",
  posts = []
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="py-16 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4">
    <div class="text-center mb-12">
      <h2 class="text-3xl font-bold mb-4 ${textColorClass}">{title}</h2>
      <p class="text-xl ${isDarkBackground ? 'text-gray-200' : 'text-gray-600'}">{excerpt}</p>
    </div>
    <div class="grid md:grid-cols-3 gap-8">
      {posts.map((post) => (
        <article class="bg-white rounded-lg shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
          {post.image && (
            <img src={post.image} alt={post.title} class="w-full h-48 object-cover" />
          )}
          <div class="p-6">
            <h3 class="text-xl font-semibold mb-2 text-gray-900">{post.title}</h3>
            <p class="text-gray-600 mb-4">{post.excerpt}</p>
            <div class="flex justify-between items-center">
              <span class="text-sm text-gray-500">{post.date}</span>
              <a href="#" class="text-blue-600 hover:text-blue-800 font-semibold">Read More</a>
            </div>
          </div>
        </article>
      ))}
    </div>
  </div>
</section>`;

    case "Newsletter":
      const newsletterTitle = texts[0] ? sanitizeText(texts[0]) : "Stay Updated";
      const newsletterDesc = texts[1] ? sanitizeText(texts[1]) : "Subscribe to our newsletter for latest updates";
      return `---
interface Props {
  title?: string;
  description?: string;
  placeholder?: string;
}

const { 
  title = "${newsletterTitle}",
  description = "${newsletterDesc}",
  placeholder = "Enter your email"
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="py-16 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4 max-w-2xl text-center">
    <h2 class="text-3xl font-bold mb-4 ${textColorClass}">{title}</h2>
    <p class="text-xl mb-8 ${isDarkBackground ? 'text-gray-200' : 'text-gray-600'}">{description}</p>
    <form class="flex flex-col sm:flex-row gap-4">
      <input 
        type="email" 
        placeholder={placeholder}
        class="flex-1 px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
        required
      />
      <button 
        type="submit"
        class="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors"
      >
        Subscribe
      </button>
    </form>
  </div>
</section>`;

    case "AboutUs":
      const aboutTitle = texts[0] ? sanitizeText(texts[0]) : "About Us";
      const aboutDesc = sanitizeText(texts.slice(1).join(" ")) || "We are a passionate team dedicated to creating amazing experiences.";
      return `---
interface Props {
  title?: string;
  description?: string;
  image?: string;
}

const { 
  title = "${aboutTitle}",
  description = "${aboutDesc}",
  image
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="py-16 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4">
    <div class="grid md:grid-cols-2 gap-12 items-center">
      <div>
        <h2 class="text-3xl font-bold mb-6 ${textColorClass}">{title}</h2>
        <p class="text-lg ${isDarkBackground ? 'text-gray-200' : 'text-gray-600'} leading-relaxed">{description}</p>
      </div>
      {image && (
        <div class="order-first md:order-last">
          <img src={image} alt="About us" class="w-full rounded-lg shadow-lg" />
        </div>
      )}
    </div>
  </div>
</section>`;

    case "Feature":
      const featureTitle = texts[0] ? sanitizeText(texts[0]) : "Our Features";
      const features = texts.slice(1, 4);
      return `---
interface Props {
  title?: string;
  features?: Array<{title: string, description: string, icon?: string}>;
}

const { 
  title = "${featureTitle}",
  features = [
    ${features.map((f, i) => `{title: "${sanitizeText(f)}", description: "Description for ${sanitizeText(f)}"}`).join(',\n    ')}
  ]
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="py-16 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4">
    <h2 class="text-3xl font-bold text-center mb-12 ${textColorClass}">{title}</h2>
    <div class="grid md:grid-cols-3 gap-8">
      {features.map((feature) => (
        <div class="text-center p-6 bg-white rounded-lg shadow-lg hover:shadow-xl transition-shadow">
          {feature.icon && (
            <div class="w-16 h-16 mx-auto mb-4 bg-blue-100 rounded-full flex items-center justify-center">
              <img src={feature.icon} alt="" class="w-8 h-8" />
            </div>
          )}
          <h3 class="text-xl font-semibold mb-4 text-gray-900">{feature.title}</h3>
          <p class="text-gray-600">{feature.description}</p>
        </div>
      ))}
    </div>
  </div>
</section>`;

    case "Card":
      const cardTitle = texts[0] ? sanitizeText(texts[0]) : "Card Title";
      const cardContent = sanitizeText(texts.slice(1).join(" ")) || "Card content goes here.";
      return `---
interface Props {
  title?: string;
  content?: string;
  image?: string;
  link?: string;
}

const { 
  title = "${cardTitle}",
  content = "${cardContent}",
  image,
  link
} = Astro.props;
---

<div id="${name.toLowerCase()}" class="bg-white rounded-lg shadow-lg overflow-hidden hover:shadow-xl transition-shadow ${paddingClasses}" ${bgStyle}>
  {image && (
    <img src={image} alt={title} class="w-full h-48 object-cover" />
  )}
  <div class="p-6">
    <h3 class="text-xl font-semibold mb-3 ${textColorClass}">{title}</h3>
    <p class="${isDarkBackground ? 'text-gray-200' : 'text-gray-600'} mb-4">{content}</p>
    {link && (
      <a href={link} class="inline-block text-blue-600 hover:text-blue-800 font-semibold">
        Learn More →
      </a>
    )}
  </div>
</div>`;

    default: // Section
      return `---
interface Props {
  title?: string;
  content?: string;
}

const { 
  title = "${title}",
  content = "${description}"
} = Astro.props;
---

<section id="${name.toLowerCase()}" class="py-12 ${paddingClasses}" ${bgStyle}>
  <div class="container mx-auto px-4">
    <h2 class="text-3xl font-bold mb-6 ${textColorClass}">{title}</h2>
    <div class="${isDarkBackground ? 'text-gray-200' : 'text-gray-600'} leading-relaxed">
      <p>{content}</p>
    </div>
  </div>
</section>`;
  }
};

export interface GeneratedComponent {
  id: string;
  name: string;
  fileName: string;
  type: string;
  code: string;
  texts: string[];
  imageCount: number;
}

/** Build one component per frame plus an index page that imports them all. */
export function generateSite(
  frames: any[],
  meta: { fileName: string; figmaURL: string; mode?: OutputMode; assets?: AssetPlan; fonts?: ResolvedFont[] }
) {
  const mode: OutputMode = meta.mode === "templates" ? "templates" : "layout";
  const counters: Record<string, number> = {};
  const components: GeneratedComponent[] = [];

  for (const frame of frames) {
    const type = frame.type || "Section";
    // Layout components are named after the Figma frame; templates after the detected section type.
    const base = mode === "layout" ? componentNameFrom(frame.name, type) : type;
    counters[base] = (counters[base] || 0) + 1;
    const name = counters[base] > 1 ? `${base}${counters[base]}` : base;
    try {
      components.push({
        id: frame.id,
        name,
        fileName: `${name}.astro`,
        type,
        code:
          mode === "layout" && frame.node
            ? layoutComponent(frame.node, { assets: meta.assets })
            : generateAstroCode(type, name, frame.texts || [], frame.color, frame.spacing, frame.dimensions),
        texts: frame.texts || [],
        imageCount: frame.imageCount || 0,
      });
    } catch (err) {
      console.warn(`Failed to generate component for frame ${frame.id}:`, err);
    }
  }

  const imports = components.map((c) => `import ${c.name} from "../components/${c.fileName}";`).join("\n");
  const tags = components.map((c) => `    <${c.name} />`).join("\n");
  const title = meta.fileName.replace(/[<>]/g, "");
  const fonts = mode === "layout" && meta.fonts?.length ? `\n${fontHead(meta.fonts)}` : "";

  const indexFile = `---
// Generated by Figstro from ${meta.figmaURL}
${imports}
---

<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <!-- Tailwind Play CDN for a quick preview. For production, install Tailwind: npx astro add tailwind -->
    <script is:inline src="https://cdn.tailwindcss.com"></script>${fonts}
  </head>
  <body class="min-h-screen bg-gray-50 font-sans antialiased">
${tags}
  </body>
</html>
`;

  return { components, indexFile };
}
