<div align="center">

# Figstro

**Turn Figma frames into Astro components.**

Paste a Figma link and get one typed `.astro` component per frame, with Tailwind classes, plus a page that wires them all together.

[**Try it →**](https://figstro.petipois.com) &nbsp;·&nbsp; [Report a bug](https://github.com/petipois/figstro/issues) &nbsp;·&nbsp; [Contribute](#contributing)

[![MIT License](https://img.shields.io/github/license/petipois/figstro?color=ff5d01)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/petipois/figstro?style=flat&color=ff5d01)](https://github.com/petipois/figstro/stargazers)
[![Built with Astro](https://img.shields.io/badge/built%20with-Astro-ff5d01?logo=astro&logoColor=white)](https://astro.build)

![Figstro landing page](docs/landing.png)

</div>

## About

Figstro started as my project for the Hacktober 2025 hackathon, built to skip the boring part of going from design to code: hand-tracing every layer of a Figma file into markup. It's now free to use and open source under the MIT license.

It won't replace a developer. It gives you a clean, editable starting point you can drop into an Astro project and refine.

## Features

- **Matches your auto layout.** The default output mirrors your layer tree, nested as deep as it goes. Auto layout becomes flexbox: direction, gap, padding, alignment (including space-between), wrap with its own row gap, negative spacing, and Fill / Hug / Fixed sizing. Layers without auto layout, and absolutely positioned ones, are placed by their offsets and constraints.
- **Exact values, tidy classes.** Values on Tailwind's scale use scale classes (`p-4`, `gap-2.5`); odd ones use exact values (`pt-[18px]`, `gap-[13px]`). The output works with Tailwind v3 and v4.
- **Styles carried over.** Solid and linear-gradient fills, strokes, corner radii, shadows, blurs, opacity, clipping, and text styles (font, size, weight, line height, letter spacing, alignment, case, truncation).
- **Works on small screens.** Output matches your design from the `md` breakpoint (768px) up. Below it, wide rows of blocks (a hero's copy and image, a row of cards) stack into a column, other wide rows (like a nav) wrap, large padding, gaps and headings shrink, and fixed widths stop at the screen edge.
- **Real images and icons.** Image fills are downloaded from Figma into `public/images/` and used as `<img>` tags, or as backgrounds when layers sit on top of them. Icons and logos (vectors, and frames made only of vectors) are exported as SVG: small ones are inlined into the component, larger ones saved as files.
- **Fonts loaded.** The page loads every font family the design uses from Google Fonts, with just the weights and italics it needs. Fonts that aren't on Google Fonts get a note telling you to add them, and every font class has a generic fallback.
- **Or section templates.** Prefer clean, prop-driven components? Switch the output to templates: one `.astro` file per frame with a typed `Props` interface and your copy as defaults. Recognises Navbar, Hero, Feature, Card, CTA, Testimonial, Gallery, Newsletter, Blog, About and Footer.
- **Ready-to-run page.** An `index.astro` imports every component in order.
- **Zip download.** Laid out as `src/pages`, `src/components` and `public/images`, so you can unzip it straight into a project.
- **Private files work.** Figstro reads files with *your* Figma token, so anything your account can open can be converted. Nothing has to be made public.
- **Your token stays with you.** It's kept in your browser and only sent while a conversion runs. The server never stores or logs it.

![Figstro converter showing generated components](docs/converter.png)

## Using Figstro

1. Sign in at [figstro.petipois.com](https://figstro.petipois.com).
2. In Figma, go to **Settings → Security → Personal access tokens**, generate a token with read-only **File content** access, and paste it into the converter.
3. Paste a Figma file link and click **Convert**.
4. Copy individual files, or download the zip.

**Tips:**
- Use auto layout in Figma wherever you can. It translates to flexbox one-to-one and adapts to small screens; layers placed by hand get fixed positions.
- Download the zip soon after converting: Figma's image links expire after a while. If one has, convert again.
- Name your top-level frames (`Hero`, `Navbar`, `Pricing card`…). Component files are named after them, and section templates use the names to pick a type.

## Run it yourself

### Prerequisites

- Node.js 18.20+ (20 or later recommended)
- A [Clerk](https://clerk.com) application for sign-in
- An [Appwrite](https://appwrite.io) project with one table for user records

### Setup

```sh
git clone https://github.com/petipois/figstro.git
cd figstro
npm install
```

Create a `.env` file in the project root:

```sh
# Clerk
PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Appwrite
PUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
PUBLIC_APPWRITE_PROJECT_ID=...
PUBLIC_APPWRITE_DB=...
PUBLIC_APPWRITE_TABLE=...
```

No Figma token is needed on the server: each user brings their own.

#### Appwrite table

| Column | Type | Notes |
| --- | --- | --- |
| `user_id` | string | Clerk user ID |
| `email` | string, optional | Contact email |
| `credits` | integer, optional | Legacy column from the paid version; set to 0 |

The app uses Appwrite's web SDK without an API key, so the table needs create, read and update permissions for **Any**. Moving to `node-appwrite` with a server API key, so the table can be locked down, is a welcome contribution.

### Develop

```sh
npm run dev      # http://localhost:4321
npm run build    # production build
```

The site deploys to Netlify as-is (`@astrojs/netlify` adapter). Add the same environment variables in your Netlify site settings.

## How it works

```
Figma link ──► /api/convert ──► Figma REST API (with the user's token)
                    │
                    ├─ src/lib/figma.ts      reads top-level frames: text, fills, padding, images
                    ├─ src/lib/layout.ts     "Match my auto layout": walks the layer tree → flexbox markup
                    ├─ src/lib/assets.ts     image fills and SVG icons from Figma's image endpoints
                    ├─ src/lib/fonts.ts      fonts used, checked against Google Fonts
                    ├─ src/lib/generator.ts  "Section templates", plus the index page
                    ▼
            components + index.astro ──► converter UI (copy, download, zip)
                                               │
                                     images ◄──┴── /api/asset (download proxy)
```

### Project structure

```
src/
├── components/
│   ├── Figstro.vue        # the converter UI: token setup, results, zip download
│   ├── Header.astro, Footer.astro, GitHubStar.astro, …
├── lib/
│   ├── figma.ts           # Figma API client and frame parsing
│   ├── layout.ts          # layer tree + auto layout → Tailwind flexbox markup
│   ├── assets.ts          # image and SVG export, SVG sanitizing
│   ├── fonts.ts           # font collection and Google Fonts links
│   ├── generator.ts       # section templates and the index page
│   ├── zip.ts             # tiny dependency-free zip writer
│   ├── appwrite.ts        # user records
│   └── consts.ts          # copy, links and repo settings
├── pages/
│   ├── index.astro        # landing page
│   ├── converter.astro    # the app (sign-in required)
│   ├── api/convert.ts     # Figma link → components
│   └── api/asset.ts       # downloads exported images for the zip
└── styles/starwind.css    # Tailwind v4 theme and brand tokens
```

**Stack:** Astro (SSR) · Vue · Tailwind CSS v4 · Clerk · Appwrite · Netlify

## Limitations

- **Small screens use rules, not your mobile design.** Stacking, wrapping and shrinking follow general rules. If you have a separate mobile frame in Figma, it's converted as its own component, not merged in as breakpoints. Frames without auto layout keep fixed positions.
- **Image fills are the original file.** Crops and filters set in Figma aren't applied, and `alt` text comes from the layer name, so check it.
- **Fonts outside Google Fonts** need adding yourself (the generated page says which).
- **Big files:** images and icons are fetched within a few seconds' budget, up to 60 images and 150 icons. Any that don't make it keep a placeholder, and the result says how many.
- **Not yet supported:** radial and angular gradients, mixed styles inside one text layer (the layer's main style is used), Figma's grid auto layout (its children are placed by position), rotation, and blend modes.
- **Section templates** use rule-based detection, so unusual frames may get the wrong template. Naming them helps.
- `/api/convert` allows 30 conversions per user every 10 minutes (kept in memory, per server instance).

## Contributing

Contributions are very welcome, especially:

- **Detection rules** for frames Figstro gets wrong (`detectComponentType` in `src/lib/figma.ts`)
- **New component templates** in `src/lib/generator.ts`
- **Better small-screen rules**, and the gaps listed under [Limitations](#limitations)
- **Locking down Appwrite** with a server API key

To contribute:

1. [Open an issue](https://github.com/petipois/figstro/issues) describing the bug or idea. A screenshot of the Figma frame helps a lot.
2. Fork the repo and create a branch.
3. Run `npm run build` to check that everything compiles.
4. Open a pull request.

If Figstro saves you time, a ⭐ on GitHub helps other developers find it.

## License

[MIT](LICENSE)
