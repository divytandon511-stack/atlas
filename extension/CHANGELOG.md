# Changes

## 0.4.0

- Map large workspaces in Overview mode with progress updates and iterative cycle detection. Choose a smaller source folder for detailed call analysis.
- Follow conditional imports, simple template strings, concatenations and local constants. Inspect inferred dependencies and jump to unresolved runtime expressions.
- Resolve conventional package subpaths and avoid treating fixture manifests as workspace packages.
- Limit large impact lists to the nearest 300 files and keep the full count.

## 0.3.0

- Choose a source folder within a large local workspace, including from the Explorer context menu.
- Resolve repository-root imports, root TypeScript path mappings and conventional local package entry points.
- Include TypeScript declarations and distinguish Vue, Astro and Svelte component imports from missing scripts.
- Expand the local index budget to 3,500 candidate files and 16 MB. Delay automatic rebuilds for larger projects.

## 0.2.1

- Group repeated route registrations and link to model definitions and matching AI source lines.
- Start larger graphs in a focused view.

## 0.2.0

- Introduce an editor map, source navigation, CodeLens, Git comparison and optional local questions.
