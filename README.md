# Atlas · Codebase intelligence for VS Code

Explore imports, inspect source-linked API journeys and estimate downstream impact while editing JavaScript and TypeScript. Atlas runs locally in a trusted workspace. The browser app is available as a standalone companion.

![Atlas extension map and file inspector](docs/editor.png)

## Start in the editor

1. Install from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=DivyTandon18.atlas-local-map) or install the VSIX with **Extensions → Install from VSIX…** or run `code --install-extension Atlas-0.4.0.vsix`.
2. Open a trusted local project. Select the Atlas activity icon or run **Atlas: Open Architecture Map**.
3. Select a module to inspect dependencies. Select it again to open the file. Use **Review impact** for the reverse import graph.
4. Try **Routes** on an Express project or **Git** to compare two committed revisions without changing your checkout.

The worker re-indexes after a 650 ms pause (1.8 seconds above 500 source files) in edits, including unsaved buffers. The map focuses on neighboring files for workspaces over 80 source files. CodeLens shows counts of resolved calls. A diagnostic appears on edited files with three or more downstream modules. This estimates potential impact from imports. It cannot predict whether a change breaks behavior.

**Ask Atlas** is optional. A submitted question and up to four matching source excerpts go to the local Ollama endpoint at `127.0.0.1:11434` with `llama3.2:latest`. The response includes links to the retrieved evidence. Verify AI suggestions against the code.

For larger repositories, use **Atlas → Choose source folder**. Atlas switches to **Overview** above 3,500 inputs or 16 MB. Overview analyzes one file at a time, retains the import graph and up to 50 symbols per file, and updates on save or manual refresh. Select a smaller folder for type-aware call tracing, export counts, local constant resolution and Ask Atlas. The impact list shows the nearest 300 files.

The editor accepts up to 25,000 candidates and 300 MB of included input. It counts skipped files over 4 MB in the status line. Git comparisons require both snapshots to fit within 25,000 files, 192 MB and 4 MB per file. Large scans can use substantial memory. Use a source folder on smaller machines. Atlas reads root tsconfig path mappings and conventional local package entries. Source outside the selected folder is excluded. See the [pinned benchmark results and release checklist](docs/VALIDATION.md).

## Build the extension

Use Node 24.12+ and npm. From this repository run the following commands.

```sh
npm ci
npm ci --prefix packaging
npm run check
npm run package:vsix
```

For extension development, run `code --extensionDevelopmentPath="$PWD/extension" /path/to/trusted/repo` after building. See the [editor guide](extension/README.md) for settings and limits.

## Browser companion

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

## Try the examples

**Atlas Core** opens on the analysis entry point. Select parser.ts, choose Analyze impact, then follow the direct importer back to its source. Numbers on graph nodes count unique outgoing and incoming file dependencies. The header counts import occurrences.

**Dispatch API** is a static source fixture. Select it from the project menu, then open API routes and inspect POST /shipments. Follow createShipment into schedule and inspect the Prisma models. The call tree uses source order, stops at unresolved bodies and limits each handler to six levels and 60 displayed steps. It does not execute the API or connect to a database.

## Offline distribution and tests

- `npm run portable` builds a standalone `Atlas.html` with worker code, compiler and fonts embedded. Open it directly in Chrome. No running server is needed.
- `npm run browser` tests that generated file with networking disabled. Local runs use installed Chrome.
- `npm run check` runs engine tests, type-checks, builds the web app and editor extension, then tests the compiled extension analysis worker.
- `node scripts/benchmark.ts` exercises synthetic import chains of 100–2,000 tiny files. It checks edge counts, calls and transitive reach. These timings cover in-memory analysis only and do not establish performance on similarly sized production repositories.
