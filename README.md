# Atlas · Local codebase explorer

Explore a JavaScript or TypeScript project as a map of imports. Follow a connection to its source line, find the callers of a module and estimate the reach of a change. The example indexes the actual Atlas core, worker, test and command-line sources.

![The Atlas workspace](docs/workspace.png)

## Run locally

Use Node 24.12+ and npm. Run `npm ci`, then `npm run dev`. Open the local URL and choose **Open folder**. The file picker grants an in-memory snapshot of the chosen folder. Reopen to refresh. Click the Atlas wordmark to restore the example. Use ⌘K or Ctrl+K for file and symbol search.

The browser parses source inside a worker. No account, tokens, remote analysis service or external fonts are needed. The scanner does not execute repository code. Reports and diagrams contain paths and relationships. Review exports before sharing.

## Inspect Git history

From Atlas, run the following against a trusted local repository with at least two commits.

```sh
node scripts/snapshot.ts /path/to/repo HEAD~1 HEAD > atlas.json
```

Load the output in **Git comparison** to compare module and import changes between the two commits. The script reads Git objects without checking them out.

## Architecture

- A TypeScript compiler host resolves files from memory. The parser records symbols, static calls and import locations.
- Forward and reverse adjacency maps power breadth-first impact analysis. Tarjan's algorithm identifies strongly connected groups.
- React renders an interactive SVG. The sample uses curated positions. Imported folders use Dagre layout. The graph switches to a bounded neighborhood above 80 files.
- Express-style route inventory and a Prisma schema summary augment the file graph.
- The browser limits input to 2,000 source files, 12 MB total and 1 MB per file. Hidden directories, generated output, dependencies, declaration files and minified JS are skipped.

## Boundaries

Relative module resolution is approximate. Bare packages and aliases are listed separately. Types can contribute edges. Dynamic dispatch, generated code and runtime middleware may differ from static results. Prisma support reads conventional multiline model declarations. Control-flow counts highlight files for review and do not measure quality.

Run `npm run check` to test and build. The static build goes to `dist/`.
