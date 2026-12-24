# Atlas · Codebase Intelligence

Start with a source file. See its imports and dependents, follow a call to its definition, or check which modules a refactor could reach. Atlas analyzes JavaScript and TypeScript on your machine.

## First map

1. Open a trusted local project. Choose **Atlas** in the Activity Bar, then **Architecture map**. You can also run **Atlas: Open Architecture Map** from the Command Palette.
2. Select a node to inspect it. Select it again to open the file. Search for files or symbols from the top bar.
3. Use **Impact** to follow imports in reverse. **CodeLens** lists resolved calls above their definitions. Files with unsaved changes and three or more downstream modules get a review reminder.
4. For a large monorepo, right-click a folder in Explorer and choose **Atlas: Choose Source Folder**. Run that command again from the Command Palette to restore the whole workspace folder.

## Explore the code

- **Routes** groups literal Express-style routes by method and path, including repeated registrations. Filter by route or Prisma model and jump to the declaration.
- **Health** lists circular import groups, unresolved paths and files with many branches.
- **Git** compares two committed revisions in a local Git repository without switching branches. Open the repository root and install Git to use this feature.
- **Ask Atlas** is optional. With Ollama running locally and the llama3.2:latest model installed, ask about the selected file. Check answers against the linked excerpts.

## Dynamic dependencies

Atlas follows literal imports and require calls. It can also infer finite alternatives from string concatenation, template literals and conditional expressions, including simple same-file constants in detailed mode. The inspector marks inferred dependencies. These are possible paths and can affect impact and cycle results. Check **Runtime paths** in the selected module for expressions that need human review. Atlas stops expansion at 16 alternatives and never runs your code to guess a path.

## Local data and limits

Atlas reads supported source files, including unsaved buffers, plus package manifests and root TypeScript path mappings. Analysis does not execute the indexed code. Atlas has no telemetry or hosted account requirement. Submitting a question sends your text and up to four source excerpts to Ollama at 127.0.0.1:11434. You control that service. Avoid including secrets in questions.

Atlas switches to **Overview** above 3,500 inputs or 16 MB. Overview analyzes one file at a time, retains the import graph and up to 50 symbols per file, and updates on save or manual refresh. Select a smaller folder for type-aware call tracing, export counts, local constant resolution and Ask Atlas. The impact list shows the nearest 300 files.

The editor accepts up to 25,000 candidates and 300 MB of included input. It counts skipped files over 4 MB in the status line. Git comparisons require both snapshots to fit within 25,000 files, 192 MB and 4 MB per file. Large scans can use substantial memory. Use a source folder on smaller machines. Hidden folders, common build outputs and symlinks are skipped. Detailed mode re-indexes after a pause in edits. Large graphs show a limited neighborhood. Folder analysis excludes outside dependencies from impact and cycle calculations.

Static references include type imports. Atlas supports conventional package entry points and simple path mappings. It cannot infer every bundler alias, generated module, runtime callback or dynamic import. It does not run or monitor your application. A missing reference is a reason to inspect the source.

## Settings

- `atlas.codeLens` controls inline caller counts and file impact links.
- `atlas.impactWarnings` controls diagnostics for edited files.

Both settings default to enabled. Restricted Mode and virtual workspaces are unsupported.
