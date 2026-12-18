# Figstro: Figma to Astro

Connect your own Figma personal access token, paste a Figma file link, and get one Astro component per top-level frame, plus an `index.astro` that imports them all.

## Stack

Astro (SSR on Netlify) · Vue islands · Tailwind v4 · Clerk (auth) · Appwrite (user records)

Figstro is free: signed-in users convert as many files as they like, using their own Figma token. `/api/convert` has a light per-user rate limit (30 conversions per 10 minutes, per server instance).

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk auth |
| `PUBLIC_APPWRITE_ENDPOINT`, `PUBLIC_APPWRITE_PROJECT_ID`, `PUBLIC_APPWRITE_DB`, `PUBLIC_APPWRITE_TABLE` | User records (`user_id`, `email`; legacy `credits` column is set to 0) |

## Figma access

Each user brings their own Figma personal access token (read-only **File content** scope). The converter keeps it in the user's browser (`localStorage`, or `sessionStorage` if they untick "Remember on this device") and sends it in the body of each `/api/convert` request. The server uses it for that one Figma API call and never stores or logs it.

## Develop

```sh
npm install
npm run dev
```

## License

[MIT](LICENSE). Contributions welcome.
