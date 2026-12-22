import path from "node:path";

/** The only place environment variables are read. */
export function config() {
  const root = process.env.COMMAND_CENTER_REPO_ROOT ?? path.resolve(process.cwd(), "../..");
  const dataDir = process.env.COMMAND_CENTER_DATA_DIR ?? path.resolve(process.cwd(), "data");
  return { repoRoot: path.resolve(root), dataDir: path.resolve(dataDir) };
}
export type Config = ReturnType<typeof config>;
