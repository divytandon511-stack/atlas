# Atlas 0.3.0 validation

## Public source benchmarks

Each link pins the tested Git revision. Times are individual local runs with Node on Apple silicon. They include starting the compiled worker, transferring input, analysis and returning results. Disk reads, editor startup and rendering are excluded. The runs do not estimate production latency or infer an accuracy percentage.

| Project | Scope | Files | Import references | Unresolved relative references | Worker time |
|---|---|---:|---:|---:|---:|
| [Vue core](https://github.com/vuejs/core/tree/cb2be66e95121a26a3ed27eda0810cd397b95ac5) | Repository | 534 | 1,937 | 26 | 1.447 s |
| [TanStack Query](https://github.com/TanStack/query/tree/40991b1632e48d50b43c0016fdf4253bd78bc62e) | Repository | 2,304 | 4,071 | 71 | 2.352 s |
| [Express](https://github.com/expressjs/express/tree/43fca52d28a422c8be48fd489cbd4f2d6152bab6) | Repository | 142 | 160 | 0 | 0.365 s |
| [VS Code](https://github.com/microsoft/vscode/tree/251e150aa728557026b253cdf0e55c88e3da268c/src/vs/editor) | src/vs/editor | 930 | 5,800 | 20 | 2.544 s |

Counts cover tracked, supported source files after exclusions. Manifests are inputs but do not become graph nodes. Imports count occurrences, including type-only dependencies. The remaining unresolved references include generated framework files, absent build outputs and test fixtures. The editor scope has 3,949 additional relative imports outside the selected folder. They are excluded from the local graph. The full VS Code tree exceeded the 3,500-input limit and correctly offered folder selection.

The script checks that link endpoints and call locations exist, that forward and reverse relationships agree, and that a specific known import per repository points to the expected source line and file. Cases include a root CommonJS import, Vue's multiline re-export, a TanStack workspace package and a VS Code .js specifier resolving to TypeScript.

## Reproduce

Use a clean checkout of a linked revision without installing the target project's dependencies. From the Atlas root after npm ci, run the following.

```sh
npm run extension
node scripts/oss-check.mjs /path/to/core
node scripts/oss-check.mjs /path/to/query
node scripts/oss-check.mjs /path/to/express
node scripts/oss-check.mjs /path/to/vscode src/vs/editor
```

Separately, isolated VS Code extension hosts loaded source-only fixtures copied from these revisions with third-party extensions disabled. The tests activated Atlas, checked indexing, invoked the map command and verified the tab opened. VS Code tested both the full-root limit and selecting src/vs/editor. No repository application code was launched. These smoke tests do not verify every interaction on every project.

## Release checklist

- Run npm ci at the root and npm ci --prefix packaging to install the pinned packaging tools.
- Run npm run check, npm run portable, npm run browser and npm run package:vsix. Verify the VSIX with unzip -t and install it into a test profile.
- Confirm ownership of the exact publisher ID in the [Marketplace management portal](https://marketplace.visualstudio.com/manage). The current identifier is DivyTandon18. If it changes, update extension/package.json, rebuild and reinstall. A different publisher creates a different extension identity.
- Review the extension README, license notice and third-party notices before releasing. The repository remains private. The public manifest intentionally omits its private URL.
- Only upload after authorizing publication. Keep credentials out of the repository. See the [VS Code publishing guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension).

## 0.4.0 overview and platform checks

The [VS Code checkout](https://github.com/microsoft/vscode/tree/1e006e43601fb480563f8963045818048b153eb5) had 15,923 eligible candidates. One 8.39 MB colorization test fixture exceeded the per-file ceiling. On the remaining 255,405,411 bytes the worker reported 15,797 modules, 181,179 import references, 167 cycle groups and 427 unresolved relative paths in 18.579 seconds on one local run. This excludes disk access and UI time. The isolated macOS VS Code host using the source-only copy returned the same module and reference counts and switched to 930 modules and 5,800 imports in src/vs/editor.

Run npm run check followed by node tests/platform.mjs (use xvfb-run -a on headless Linux). The platform fixture generates 3,503 input files in a temporary directory, checks inferred links, switches to detailed analysis, queries CodeLens and opens the Atlas tab. This is an extension host smoke test. It does not cover every UI control or Ollama. Run Atlas platform checks manually on GitHub for Windows and Ubuntu.
