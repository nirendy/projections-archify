# Projections × Archify

A native [GitHub Next Projections](https://github.com/githubnext/projections) 0.9.0 renderer for sequences, dependency graphs and hierarchical data using [Archify](https://github.com/tt-a1i/archify) 3.4.0. No server or LLM. Experimental, not affiliated with either project.

![Heft remote disk scan, rendered by Projections](examples/heft.png)

## Try it in Heft

Check out the [Heft example branch](https://github.com/nirendy/heft/tree/feat/archify-sequence). Review the extractor and renderer before granting trust, then run in that checkout:

```sh
projections show -p heft-sequence --trust --html heft.html
```

Open `heft.html` locally. Select a participant or message. The scenario follows a successful agent scan with one progress sample. The extractor checks Rust source landmarks, not runtime events; its ordering is authored, not inferred. The poll interval and tree compaction limit come from code. Missing landmarks drop the corresponding messages. No POSIX fallback or error paths are shown.

## Review a change

Use the same extractor on both revisions (including when the base predates this projection). Run the first command from Heft with a trusted definition and the second from this adapter after setup. Substitute absolute paths for the files if switching directories.

```sh
projections compare "$(git merge-base origin/main HEAD)..HEAD" -p heft-sequence --definition-revision HEAD --trust --output /tmp/comparison.json
node review.mjs /tmp/comparison.json /tmp/review.html 'Heft · Remote disk scan over SSH'
```

The self-contained page opens on **Changes**. Click a summary item to locate the arrow or participant; Before and After show the corresponding snapshots. Green +, amber ~ and rose − indicate added, modified and removed. The review uses stable IDs and Projections’ default one-to-one comparison. It does not infer behavior from unmodeled code edits. When the extractor itself is new, unchanged source behavior is not reported as added. Heft publishes this page separately from the default GitHub Next artifact.

## Graph, file and type projections

Use `graph-dist/` as a shared renderer bundle for `architecture/v0`, `database/v0`, `dag/v0` and `treemap/v0`. For example, Heft puts it in `.github/projections/heft-boundaries/renderer` once and references that same directory in all eleven graph definitions. The existing extractors and rules stay in place. Keep `dist/` for the ordered sequence schema.

CLI contracts with explicit command roles use a compact command reference instead of a hierarchy: choose a command to see its usage, positional arguments in source order, allowed values and defaults. Select an option for extracted source details. A `database/v0` command table has `data.role: command`; its columns declare `subcommand`, `option` or `positional`. Arguments carry an `occurrence` tagged as `required`, `optional`, `default`, `flag`, `repeatable` or `unless`. See the [command example](checks/fixtures/heft-cli.json). A table with a dash-prefixed label alone never selects this view.

The graph viewer uses Archify’s architecture compiler for jobs and small dependency neighborhoods, and its tree compiler for folders, types, fields, exports and large fan-outs. Use the section selector to switch between owners. The source map is a hierarchy with line counts, not a size-weighted treemap. Reference leaves describe outgoing relationships rather than ownership. Select items to inspect the full extracted data, including old and new values on changed items. **Find a change** jumps to the relevant section.

For a standalone Before / Changes / After page with no browser network access, use the prebuilt graph bundle (no Archify installation needed):

```sh
npm ci --omit=dev --ignore-scripts
node review.mjs comparison.json graph.html
```

The input is a saved Projections comparison. Heft uses a separate publisher for GitHub PR artifacts; the official Projections integration still publishes its own built-in views.

## Reuse

Copy `dist/` including notices to `.github/projections/<id>/renderer/` and set the definition's `renderer` to `{"bundle":".github/projections/<id>/renderer"}`. Provide a graph like [this fixture](examples/heft.json): entities are participants with `label` and `data: {order, type, sublabel}`; relationships are messages with `from`, `to`, and `data: {order, phase, variant, label}`. Use unique integer orders per collection. A dependency graph without message order isn't a sequence.

This uses Archify SVG inside the Projections host, not the full Archify editor. Supports single revisions, inline diff, side-by-side and swipe endpoints, not animated comparison. The official PR renderer uses built-ins; Heft's Verify job exports separate interactive HTML. Projections' strict renderer audit is not clean: Archify uses its own colors, typography, dashed return arrows and SVG paths; selection rings and bottom spacing also need work. Long labels may fail Archify layout checks.

## Build or update (Node 24)

```sh
npm ci
npm run setup
git config core.hooksPath .githooks
CHROME=/path/to/chrome npm run verify
```

Verification runs formatting and lint checks, strict TypeScript, the browser build, behavioral checks and two wrapped-page regressions. Set `CHROME` to the Chrome executable for the hook or install Chromium with `npx playwright-core install chromium`. After intentional source changes, run `npm run build` and stage the updated bundles before verification.

`setup.sh` fetches a pinned Archify commit. `archify/build.mjs` isolates its synchronous SVG paths, excludes Node CLI operations, uses English messages and extracts theme styles. Updating Archify may require adapting these build steps. Tests check SVG parity against the original renderer. Copy the rebuilt `dist/` and `graph-dist/` to consuming projects after reviewing changes.

For the standalone Archify viewer instead of the Projections shell:

```sh
node export.mjs examples/heft.json scan.json 'Heft remote scan'
node .cache/archify/archify/bin/archify.mjs render sequence scan.json scan.html --quality showcase
```

Third-party code, font licenses and modification notices are in [the bundle notices](dist/THIRD_PARTY_NOTICES.txt).
