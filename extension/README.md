# Atlas · Codebase Intelligence

Open a trusted local JS or TS workspace, select Atlas in the Activity Bar and choose Architecture map. Click a node to inspect it and click it again to open source. Imports and references are inferred statically. Type references, aliases and dynamic dispatch may differ from runtime behavior.

- **Impact** follows reverse dependencies. CodeLens lists resolved call sites. Dirty files with at least three downstream modules get a review reminder. Configure `atlas.codeLens` and `atlas.impactWarnings` in settings.
- **Routes** shows Express-style literal handler paths and Prisma models.
- **Git** compares commits or branch tips from a Git workspace root without switching branches.
- **Ask Atlas** sends the submitted question and up to four short excerpts to Ollama on 127.0.0.1 using llama3.2:latest. No hosted AI service is required. Verify the generated answer with the source links.

The extension reads the active workspace folder and includes unsaved source changes. Indexing runs in a worker with a 650 ms debounce. Limits are 2,000 files, 1 MB per file and 12 MB total. Large graphs use a focused neighborhood.
