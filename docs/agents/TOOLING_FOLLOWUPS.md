# Agent tooling: known small follow-ups

These come from the last independent review of the agent helper scripts
(`scripts/save-page-text.ts`, `scripts/agent-scratch.sh`,
`scripts/about-story-check.ts` and their tests). That review found no High or
Medium problems. These are the Low items left open. None touches the live site
or the database.

1. **`save-page-text.ts`: the "inside a git repo" check can be faked.** Someone
   who can already plant a `.git` folder can fool it. Proper fix: anchor `./tmp`
   on the tool's own location, `join(dirname(fileURLToPath(import.meta.url)),
'..', 'tmp')`, instead of the current folder.
2. **`scripts/agent-scratch.sh` does not re-check the label folder** with
   `check_folder "$dir" dir` after `mkdir -p`. On a shared sticky base folder
   another user could swap it in between (a race). Add the re-check.
3. **Some tests are skipped for non-root users.** In
   `tests/unit/save-page-text.test.ts` the ownership test only runs as root, and
   the git-repo test is skipped when `/dev/shm` is missing. A CI job that runs
   as non-root therefore skips them.
4. **One test needs a git checkout.** The test "accepts /tmp, folders inside it,
   and ./tmp" needs the working folder to be inside a git checkout, so it fails
   in a `git archive` export.
5. **`isSafeRoot` refuses any root that contains `HOME`.** With `HOME=/tmp`,
   `/tmp` cannot be used as an output root. This fails closed (safe), just
   inconvenient.

Also noted: `about-story-check.ts` treats a `<slug>.txt` stub under 50 words as
failing, even if a good `<slug>.about.txt` exists. Strict but safe.
