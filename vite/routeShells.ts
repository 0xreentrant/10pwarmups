// GitHub Pages answers 200 only for a path with a file behind it, so each app route gets a copy of index.html.

const SERIES = "ABCDEFGH".split("")

/** Warmup ids from server/seed.sql. The build doesn't fetch the live catalog. */
export function warmupIdsFromSeed(seed: string): string[] {
  return Array.from(seed.matchAll(/^INSERT INTO warmups VALUES\('([^']+)'/gm), match => match[1])
}

export function routeShellPaths(warmupIds: readonly string[]): string[] {
  return [
    "all", "progress", "privacy", "terms", "admin", "tagger",
    ...SERIES.map(letter => `series/${letter}`),
    ...warmupIds.flatMap(id => [
      id,
      ...["review", "training", "completed"].map(page => `${id}/${page}`),
      `tagger/${id}`,
      ...["edit", "train", "review"].map(mode => `tagger/${id}/${mode}`),
      `beta-test/${id}`,
      ...["review", "train", "completed"].map(page => `beta-test/${id}/${page}`),
    ]),
  ]
}
