import { githubRepo } from "./consts";

let cache: { stars: number | null; at: number } | null = null;

/** Star count for the public repo, cached for an hour. Null if GitHub can't be reached; the button hides the count when it is null or 0. */
export async function getRepoStars(): Promise<number | null> {
  if (cache && Date.now() - cache.at < 60 * 60_000) return cache.stars;
  let stars: number | null = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${githubRepo}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "figstro-site" },
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok) stars = (await res.json()).stargazers_count ?? null;
  } catch {
    /* show the button without a count */
  }
  cache = { stars, at: Date.now() };
  return stars;
}
