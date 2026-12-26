# Projections × Archify

Turn a [GitHub Next Projections](https://github.com/githubnext/projections) comparison into an interactive [Archify](https://github.com/tt-a1i/archify) review. Switch between **Before**, **Changes** and **After**, or select a changed item to see its source data. The resulting HTML works offline.

![Heft remote disk scan rendered with Archify](examples/heft.png)

[Example pull request](https://github.com/nirendy/heft/pull/12) · [Published diagrams](https://github.com/nirendy/heft/pull/12/artifacts) · [Download renderer bundles from CI](https://github.com/nirendy/projections-archify/actions/workflows/verify.yml)

## Build from source

Use Node.js 24, npm, Bash, curl and tar. The setup step fetches a pinned version of Archify. The build writes both renderers to the ignored `dist/` directory.

```sh
npm ci
npm run setup
npm run build
```

To try a sequence without a repository, run this from the adapter checkout:

```sh
node export.mjs examples/heft.json .cache/scan.json 'Heft remote scan'
node .cache/archify/archify/bin/archify.mjs render sequence .cache/scan.json .cache/scan.html --quality showcase
```

## Review a pull request

In the project being reviewed, use the same extractor for both revisions. Review the code before granting `--trust`.

```sh
projections compare "$(git merge-base origin/main HEAD)..HEAD" \
  -p heft-sequence --definition-revision HEAD --trust --output /tmp/comparison.json
```

Then run the adapter from its checkout:

```sh
node review.mjs /tmp/comparison.json /tmp/review.html
```

Open `/tmp/review.html` locally or publish it as a GitHub `embedded_html` PR artifact. The official Projections publisher uses built-in renderers. [Heft’s workflow](https://github.com/nirendy/heft/blob/feat/archify-sequence/.github/workflows/check.yml) publishes Archify separately, without executing PR code in the publishing job.

## Native Projections viewer

The `Verify` workflow also publishes a ZIP for each successful build. Extract it or use the local build. Each renderer contains an HTML entry, a manifest and third-party notices. Keep all three together.

| Bundle           | Input                            | View                                         |
| ---------------- | -------------------------------- | -------------------------------------------- |
| `dist/sequence/` | `graph/v0` with ordered messages | Sequence, including removed arrows           |
| `dist/graph/`    | `architecture/v0`, `dag/v0`      | Dependencies and workflow jobs               |
| `dist/graph/`    | `database/v0`                    | Types with fields and relations, or commands |
| `dist/graph/`    | `treemap/v0`                     | File hierarchies with sizes                  |

Copy the chosen directory into an ignored path such as `.github/projections/my-view/renderer/` and set `renderer.bundle` to that repository-relative path. Projections 0.9 does not read ignored bundles from Git revisions. Supply them explicitly when exporting a saved document:

```sh
projections show -p my-view --trust --output /tmp/snapshot.json
projections show --from /tmp/snapshot.json --projections .github/projections \
  --trust --html /tmp/viewer.html
```

### Input conventions

- [Sequences](examples/heft.json) need unique integer `data.order` values within participants and messages. The extractor supplies causal order. A dependency graph alone cannot establish it.
- Command tables declare `data.role: command`. Their columns identify subcommands, positional arguments or options and carry structured occurrence rules. See the [command fixture](checks/fixtures/heft-cli.json).
- The first section shows the whole graph, or in **Changes** each changed item with its direct relationships. Every other section shows one owner with everything it relates to. Use the section selector or **Find a change**.
- Tables become class-style types whose rows are their columns. Containers without other relationships become frames.
- The file view is a hierarchy with totals and shares of the whole, not a size-weighted treemap. Use the built-in treemap when area matters.

Only facts present in the extraction can be compared. Changes require stable IDs and one-to-one correspondence. The native viewer supports diff, side-by-side and swipe, not animated comparisons. Its strict design audit still flags some Archify styling, spacing and selection conventions.

## Contributing

After setup, install Chromium with `npx playwright-core install chromium` or set `CHROME` to an existing executable. Enable local checks with `git config core.hooksPath .githooks` and run `npm run verify`. The same command runs in CI. It checks formatting, lint, strict types, builds both renderers and tests the comparison and embedded pages.

The browser build isolates server-only imports and excludes Archify’s CLI startup. Review [the browser build](archify/build.mjs) when updating Archify. Do not commit bundles, dependency caches or generated review pages.
