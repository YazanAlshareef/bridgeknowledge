/**
 * One definition of "the same keys in both languages", shared by every copy
 * parity test. A leaf is anything that is not a plain object or array (a
 * string, or a function that builds one); its path is the dotted route to it,
 * with `[n]` for an array element. Two sets have parity when both languages
 * have exactly the same leaf paths, so a missing string, an extra one, and a
 * list that is shorter in one language all fail.
 */
export function leafPaths(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => leafPaths(item, `${path}[${index}]`));
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([key, child]) =>
      leafPaths(child, `${path}.${key}`),
    );
  }
  return [path];
}

/** Paths present in `en` but not `ar`, and in `ar` but not `en`. */
export function parityGap(set: { en: unknown; ar: unknown }): {
  onlyEn: string[];
  onlyAr: string[];
} {
  const en = new Set(leafPaths(set.en));
  const ar = new Set(leafPaths(set.ar));
  return {
    onlyEn: [...en].filter((path) => !ar.has(path)).sort(),
    onlyAr: [...ar].filter((path) => !en.has(path)).sort(),
  };
}
