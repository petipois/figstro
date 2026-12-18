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

- **One component per frame.** Each top-level Figma frame becomes an `.astro` file with a typed `Props` interface, using your copy as default values.
- **Your styles carried over.** Fills become background colours, padding becomes Tailwind spacing, and text colour is picked for contrast.
- **Section detection.** Recognises Navbar, Hero, Feature, Card, CTA, Testimonial, Gallery, Newsletter, Blog, About, Footer and generic sections from frame names and content.
- **Ready-to-run page.** An `index.astro` imports every component in order.
- **Zip download.** Laid out as `src/pages` and `src/components`, so you can unzip it straight into a project.
- **Private files work.** Figstro reads files with *your* Figma token, so anything your account can open can be converted. Nothing has to be made public.
- **Your token stays with you.** It's kept in your browser and only sent while a conversion runs. The server never stores or logs it.

![Figstro converter showing generated components](docs/converter.png)

## Using Figstro

1. Sign in at [figstro.petipois.com](https://figstro.petipois.com).
2. In Figma, go to **Settings → Security → Personal access tokens**, generate a token with read-only **File content** access, and paste it into the converter.
3. Paste a Figma file link and click **Convert**.
4. Copy individual files, or download the zip.

**Tip:** name your frames in Figma (`Hero`, `Navbar`, `Footer`, `Pricing card`…). Names are the strongest signal Figstro uses to pick a component type.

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
                    ├─ src/lib/generator.ts  picks a template per frame and writes .astro code
                    ▼
            components + index.astro ──► converter UI (copy, download, zip)
```

### Project structure

```
src/
├── components/
│   ├── Figstro.vue        # the converter UI: token setup, results, zip download
│   ├── Header.astro, Footer.astro, GitHubStar.astro, …
├── lib/
│   ├── figma.ts           # Figma API client and frame parsing
│   ├── generator.ts       # Astro code templates
│   ├── zip.ts             # tiny dependency-free zip writer
│   ├── appwrite.ts        # user records
│   └── consts.ts          # copy, links and repo settings
├── pages/
│   ├── index.astro        # landing page
│   ├── converter.astro    # the app (sign-in required)
│   └── api/convert.ts     # Figma link → components
└── styles/starwind.css    # Tailwind v4 theme and brand tokens
```

**Stack:** Astro (SSR) · Vue · Tailwind CSS v4 · Clerk · Appwrite · Netlify

## Limitations

- Only **top-level frames** become components. Nested layout isn't reproduced yet.
- Images are detected but not exported. Templates that show images (Hero, Card, Gallery, About) take an image prop for you to fill in.
- Detection is rule-based, so unusual frames may get the wrong template. Naming them helps.
- `/api/convert` allows 30 conversions per user every 10 minutes (kept in memory, per server instance).

## Contributing

Contributions are very welcome, especially:

- **Detection rules** for frames Figstro gets wrong (`detectComponentType` in `src/lib/figma.ts`)
- **New component templates** in `src/lib/generator.ts`
- **Nested layout and image export**
- **Locking down Appwrite** with a server API key

To contribute:

1. [Open an issue](https://github.com/petipois/figstro/issues) describing the bug or idea. A screenshot of the Figma frame helps a lot.
2. Fork the repo and create a branch.
3. Run `npm run build` to check that everything compiles.
4. Open a pull request.

If Figstro saves you time, a ⭐ on GitHub helps other developers find it.

## License

[MIT](LICENSE)
