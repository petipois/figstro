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

export const OPTIONS: APIRoute = async () => 
  new Response(null, { status: 204, headers: corsHeaders() });

let componentCounters: Record<string, number> = {};

const getUniqueName = (base: string) => {
  componentCounters[base] = (componentCounters[base] || 0) + 1;
  return componentCounters[base] > 1 ? `${base}${componentCounters[base]}` : base;
};

const generateTailwindSpacing = (spacing: any) => {
  const classes: string[] = [];
  
  if (spacing?.paddingTop > 0) classes.push(`pt-${Math.ceil(spacing.paddingTop / 4)}`);
  if (spacing?.paddingBottom > 0) classes.push(`pb-${Math.ceil(spacing.paddingBottom / 4)}`);
  if (spacing?.paddingLeft > 0) classes.push(`pl-${Math.ceil(spacing.paddingLeft / 4)}`);
  if (spacing?.paddingRight > 0) classes.push(`pr-${Math.ceil(spacing.paddingRight / 4)}`);
  
  return classes.join(" ");
};

const sanitizeText = (text: string) => {
  return text.replace(/['"]/g, '&quot;').replace(/\n/g, ' ').trim();
};

const generateAstroCode = (type: string, name: string, texts: string[], color?: string, spacing?: any, dimensions?: any) => {
  const title = texts[0] ? sanitizeText(texts[0]) : name;
  const description = texts.slice(1).join(" ").trim() || `This is a ${type.toLowerCase()} section.`;
  const paddingClasses = generateTailwindSpacing(spacing);
  const bgStyle = color ? `style="background-color: ${color};"` : "";
  
  // Determine if content should be light text on dark background
  const isDarkBackground = color && (
    color.includes('#') && parseInt(color.slice(1), 16) < 0x808080 ||
    color.includes('rgb') && color.match(/\d+/g)?.some(val => parseInt(val) < 128)
  );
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
      const sizeClasses = {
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
      const aboutDesc = texts.slice(1).join(" ") || "We are a passionate team dedicated to creating amazing experiences.";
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
      const cardContent = texts.slice(1).join(" ") || "Card content goes here.";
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

// POST handler
export const POST: APIRoute = async ({ request }) => {
  const headers = corsHeaders();

  try {
    // Reset counters for each generation
    componentCounters = {};

    const body = await request.json();
    const { processedFrames, metadata, figmaURL, fileKey } = body;

    if (!processedFrames || !Array.isArray(processedFrames)) {
      return new Response(JSON.stringify({ 
        success: false, 
        message: "No processedFrames provided or invalid format" 
      }), { status: 400, headers });
    }

    if (processedFrames.length === 0) {
      return new Response(JSON.stringify({ 
        success: false, 
        message: "No frames found to process. Please check your Figma file." 
      }), { status: 400, headers });
    }

    const sections: any[] = [];
    const typeCount = new Map<string, number>();

    for (const frame of processedFrames) {
      try {
        const { type, componentType, texts, name, color, spacing, dimensions } = frame;
        const finalType = type || componentType || "Section";
        
        // Track component types
        typeCount.set(finalType, (typeCount.get(finalType) || 0) + 1);
        
        const uniqueName = getUniqueName(finalType);
        const code = generateAstroCode(
          finalType, 
          uniqueName, 
          texts || [], 
          color, 
          spacing,
          dimensions
        );

        sections.push({ 
          ...frame, 
          componentName: uniqueName,
          componentType: finalType,
          code,
          fileName: `${uniqueName}.astro`,
          props: extractPropsFromCode(code)
        });
      } catch (err) {
        console.warn(`Failed to generate component for frame ${frame.id}:`, err);
        // Continue with other frames instead of failing completely
      }
    }

    if (sections.length === 0) {
      return new Response(JSON.stringify({ 
        success: false, 
        message: "Failed to generate any components from the provided frames." 
      }), { status: 400, headers });
    }

    // Generate imports and main page
    const imports = sections.map(s => 
      `import ${s.componentName} from './components/${s.componentName}.astro';`
    ).join("\n");

    const componentTags = sections.map(s => `  <${s.componentName} />`).join("\n");
    
    const pageTitle = metadata?.fileName || 'Generated from Figma';
    const indexFile = `---
// Generated from Figma design: ${figmaURL || 'Unknown'}
// File: ${metadata?.fileName || 'Unknown'}
// Generated on: ${new Date().toISOString()}

${imports}
---

<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${pageTitle}</title>
    <meta name="description" content="Generated from Figma design using Figstro" />
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
      tailwind.config = {
        theme: {
          extend: {
            fontFamily: {
              'sans': ['Inter', 'system-ui', 'sans-serif'],
            }
          }
        }
      }
    </script>
  </head>
  <body class="bg-gray-50 min-h-screen font-sans antialiased">
${componentTags}
  </body>
</html>`;

    // Generate component files for download
    const componentFiles = sections.map(section => ({
      name: section.fileName,
      content: section.code,
      type: section.componentType
    }));

    const generationStats = {
      totalFrames: processedFrames.length,
      generatedComponents: sections.length,
      skippedFrames: processedFrames.length - sections.length,
      componentTypes: Object.fromEntries(typeCount),
      processingTime: new Date().toISOString()
    };

    const response = {
      success: true,
      totalComponents: sections.length,
      sections,
      indexFile,
      componentFiles,
      generationStats,
      metadata: {
        ...metadata,
        generatedAt: new Date().toISOString(),
        figmaURL,
        fileKey
      }
    };

    return new Response(JSON.stringify(response), { status: 200, headers });

  } catch (err: any) {
    console.error("Generate API error:", err);
    
    return new Response(JSON.stringify({ 
      success: false, 
      message: err.message || "An unexpected error occurred during generation",
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
      timestamp: new Date().toISOString() 
    }), { status: 500, headers });
  }
};

// Helper function to extract props from generated code
const extractPropsFromCode = (code: string) => {
  const propsMatch = code.match(/interface Props \{([\s\S]*?)\}/);
  if (!propsMatch) return [];
  
  const propsContent = propsMatch[1];
  const propLines = propsContent.split('\n').filter(line => line.trim());
  
  return propLines.map(line => {
    const match = line.trim().match(/(\w+)\??: (.+);/);
    if (match) {
      return {
        name: match[1],
        type: match[2],
        optional: line.includes('?')
      };
    }
    return null;
  }).filter(Boolean);
};