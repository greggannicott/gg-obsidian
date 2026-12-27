# gg-obsidian (Obsidian plugin)

## Repo layout (easy to get wrong)

- This repo is developed from inside an Obsidian vault under `.../.obsidian/plugins/gg-obsidian/` (see `README.md`). Run commands from the plugin directory, not the vault root.
- Source entrypoint: `src/main.ts` (bundled by `esbuild.config.mjs` to `main.js` at repo root).

## Dev + build

- Install: `npm install`
- Dev watch (writes `main.js` with inline sourcemap): `npm run dev`
- Production build (typecheck then minified bundle): `npm run build`
- Manual test: Developer handles testing, so make code changes and let him know it is ready to test.

## Lint

- ESLint uses legacy `.eslintrc` and `eslint` is not in `devDependencies`.
- Plain `npx eslint ...` will fetch ESLint v10 (Node 20+ + flat config) and fail.
- If you need linting, install ESLint v8 locally once: `npm i -D eslint@8.57.0`, then run `npx eslint "src/**/*.ts"`.

## Release wiring (tags drive releases)

- GitHub Actions `.github/workflows/release.yml` runs on any pushed tag, builds, then creates a GitHub Release and uploads `main.js`, `manifest.json`, `styles.css`.
- Tag name must equal `manifest.json`'s version (no leading `v`). `.npmrc` sets `tag-version-prefix=""`.
- `./publish.zsh [major|minor|patch] [flags]` bumps `manifest.json`, commits, tags, and pushes (all by default). It requires `jq`. Non-interactive: runs every step without prompting. Flags: `--no-commit`, `--no-tag`, `--no-push`, `--dry-run`, `-h/--help`. Defaults to `patch` if no level given. Trigger via the `/publish` command.
- `npm run version` updates `manifest.json` and `versions.json` from `package.json`'s version (via `version-bump.mjs`). In this repo `package.json` version and `manifest.json` version are currently not aligned, so running this will overwrite `manifest.json`'s version.

## Vault content assumptions (not in this repo)

- Project/task detection is driven by frontmatter `categories` containing `[[Project]]` / `[[Task]]` (see `src/utilities.ts`). If you change category strings, filtering breaks.
- New tasks are created from `_templates/Task.md` (and any other template names used by code) via `createFileFromTemplate`; this template must exist in the vault.
- Tasks/projects are expected under `Projects/Personal/...` and `Projects/Work/...`.
- Topic notes are detected via frontmatter `tags` containing `topic`; notes are linked to topics via a frontmatter `topics` property containing wikilinks to topic notes (see `src/topics.ts`). A note can have zero or more topics.

## Adding New Selectors

- Some tasks will involve creating new selectors for specific category types. These are sorted, grouped (etc) in a way specific to the category type. When this takes place, always ask the user if they want 'Open Note by Category' and 'Insert Link by Category' to use the new selector for that category type. If they choose yes, make sure it is used when that particular category is selected.

## Naming commands that show base views

- Whenever adding a command that shows a view of a base (`.base`), name it using the convention `View {Base Friendly Name} > {Name of View}`.
- For example, the command for the `Created Today` view in `Tasks.base` is `View Tasks > Created Today`, and the overview command is `View Tasks > Overview`.

## In-flow link insertion (`:::`)

- Typing `:::` in the editor opens an inline suggest (`src/insert-link-suggest.ts`) offering grouped link-insertion entries separated by non-selectable horizontal-rule dividers. The unfiltered order is Insert Link by Category, Insert Link by Topic, divider, Insert Recently Created Note, Insert Inbox Link, Insert Journal Link, divider, Insert Experiment, divider, Insert Project, Insert Tasks, Insert Project Note. Each action delegates to the matching command function in `src/commands/`.
- The command functions (`insertLinkByCategory`, `insertLinkByTopic`, `insertRecentlyCreatedNote`, `insertExperiment`, `insertTaskLinks`, `insertProjectLink`) return `Promise<boolean>` reporting whether something was actually inserted. Keep that contract: the suggest deletes the `:::` up front and restores it on a `false` result, so a cancel leaves the document byte-identical.
- The suggest is stateless: Esc only closes it immediately. Typing a space (or any non-word char) after the colons ends the trigger for good; typing a letter reopens it. There is no position-keyed dismissal.
- `selectNoteByCategory` accepts an optional `preselectCategory` (used by "Insert Journal Link" to skip the category prompt).
- "Insert Tasks" and "Insert Project" use `insertListLines` (bullets/newlines) only when the cursor is at the start of a line or on an existing list item; otherwise they insert the links inline (comma-separated, no bullets) via `replaceSelection`. Inline task links omit the parent project prefix (only bullet form includes `[[Project]] > [[Task]]`).

## Seeding test data from the real PKM

- Paths: real PKM is `/Users/greggannicott/pkm`; test playground vault is `/Users/greggannicott/code/playgrounds/obsidian-playground` (this plugin repo sits inside it).
- Journal notes live at the PKM root with timestamped names like `2026-08-21 1200 - title.md`. Frontmatter: `categories: ["[[Journal]]"]`, optional `tags`, and `topics:` holding wikilinks to topic notes (~584 as of Aug 2026).
- Wikilink targets from those notes (topics, plus `[[Journal]]` itself) may sit anywhere in the PKM: usually root, but also `Projects/Personal/...` or `References/...`. Resolve them by basename, not path.
- To seed N journals into the playground root:
    1. Find candidates: PKM-root `.md` files (skip `_`-prefixed) whose frontmatter `categories` contains `[[Journal]]`.
    2. Randomly sample N using a fixed seed so the selection is reproducible; prefer samples where some topics repeat (useful for testing topic grouping).
    3. Copy each verbatim into the playground root, overwriting on name clash.
    4. Collect every wikilink target from the sampled notes' frontmatter plus `Journal.md`; locate each `<name>.md` anywhere in the PKM and copy it flat into the playground root so all links resolve. Note some targets are project notes (`categories: [[Project]]`) and will appear in project views too.
- Gotchas: filenames contain spaces/apostrophes/unicode — don't loop over them unquoted in bash; use a `python3` heredoc (`os.walk` + `shutil.copy2`) and exclude `.obsidian/`.

## Category breadcrumbs

A **breadcrumb chain** is the crumb trail rendered at the top of the note context panel. It is declared per category in `CATEGORY_BREADCRUMBS` in `src/note-context-panel/category-bases.ts` and rendered by `breadcrumbControl` (`src/note-context-panel/controls/breadcrumb-control.ts`), so changing that renderer changes every category.

Vocabulary:
- **Base crumb** — the category's collection base (e.g. `Songs.base` -> "Songs"). Resolved from the note's own category by default.
- **Ancestor crumb** — one or more notes taken from a frontmatter property, listed outermost first.
- **Breadcrumb chain** — base crumb + ancestor crumbs + the current note title, e.g. `Songs > {artist} > {release} > {title}`.
- **baseVia** — for categories with no collection of their own, the property whose note supplies the base (Task/Project Note use `parents`).
- **all** — when true on an ancestor, every linked note is shown (comma-separated); otherwise only the first.

Examples:

| Category | Declaration | Rendered |
|---|---|---|
| `Song` | `{ ancestors: [{ property: "artists", all: true }, "release"] }` | `Songs > {artist}, {artist} > {release} > {title}` |
| `Task` | `{ baseVia: "parents", ancestors: ["parents"] }` | `Projects > {project} > {title}` |
| `Music Release` | (no entry) | `Music Releases > {title}` (or `Music to Buy` when `to-buy` is set) |

Recipes:
- "Add breadcrumb `X > Y > {title}` to `<Category>`": add `{ ancestors: ["x", "y"] }`.
- "Make `<Category>` live under its `<parent>` note": add `{ baseVia: "parent", ancestors: ["parent"] }`.
- "Show every value of `<prop>` in the crumb": use `{ property: "prop", all: true }`.
- Missing links are skipped, so a Song without a release renders `Songs > {artist} > {title}`.
- Only the first linked note is used unless `all: true` is set.

## Settings tab (version check)
- Settings tab lives in `src/settings-tab.ts` (`GgSettingsTab`), registered in `main.ts`.
- Installed version comes from `this.plugin.manifest.version`.
- "Latest version" is fetched from the GitHub releases API (`https://api.github.com/repos/greggannicott/gg-obsidian/releases/latest`); the release tag equals the manifest version (see publish.zsh). Results are cached in memory for ~10 minutes to avoid the unauthenticated rate limit.
- All network/parse failures are caught and shown inline; the tab still renders.

## Local artifacts

- `main.js` and `data.json` are runtime artifacts and are ignored by git (`.gitignore`); releases are produced by CI from tags.

## Note Actions (category-driven menu & panel items)

A **Note Action** is a single affordance declared for a note category (or globally). It manifests in the Obsidian UI in two places: the file context menu and the note context panel. The **Action kind** determines how it behaves and how each surface renders it.

Vocabulary:
- **Note Action** — one declared affordance bound to a category (or to all notes). Unit you list per category.
- **Action kind** — its behavior/render type: `toggle`, `command`, or `choice`.
- **Surface** — `menu` (file context menu) or `panel` (note context panel). An action declares which surfaces it appears on (default: both).
- **Placement** — `top-level` (menu item at the top level) or `{ kind: "group", name: "<name>", submenu?: "<child>" }` (item inside a named submenu, e.g. "Music", or a nested submenu, e.g. "Music > Search to Buy").
- **Section** — optional grouping label within a submenu; a separator is inserted when the section changes.

Kinds (each kind's menu + panel rendering is fixed; change it once and every action of that kind benefits):

| Kind | Menu rendering | Panel rendering | Required fields |
|---|---|---|---|
| `toggle` | Checkmarked menu item | Checkbox (label + checkbox) | `get(ctx)`, `set(ctx, next)` |
| `command` | Menu item (disabled when `enabled` is false) | Button | `run(ctx)`, optional `enabled(ctx)` |
| `choice` | Submenu with checked current option + "Clear" (when clearable) | Button showing current value; opens a picker | `options`, `get(ctx)`, `set(ctx, value \| null)` |
| `link` | (none — panel-only by default) | Label + text or clickable wikilink(s) | `get(ctx) => string \| string[] \| null` |

Declaration shape (TS), e.g. in `src/note-actions/definitions/<domain>.ts`:

```ts
{
  id: "growing",
  label: "Grower",
  kind: "toggle",
  placement: { kind: "group", name: "Music" },
  section: "rotation",
  surfaces: ["menu", "panel"], // default; may be omitted
  resolveTarget: (app, file) => getRateableRelease(app, file), // null hides the action
  when: (ctx) => true, // optional extra visibility gate
  get: (ctx) => isGrowing(ctx.app, ctx.target),
  set: (ctx, next) => { /* set the boolean */ },
}
```

Registry:
- Global actions (apply to every non-template markdown note) go in `src/note-actions/definitions/` and are listed in `GLOBAL_ACTIONS` in `src/note-actions/registry.ts`.
- Category actions go in `CATEGORY_ACTIONS` keyed by the category name (e.g. `"Music Release"`).
- `getNoteActionsForFile(app, file)` resolves targets, applies `when`, de-dupes by id (first wins), and returns the final list. Both the file menu (`src/events/file-menu.ts`) and the note context panel (`src/note-context-panel/`) render from this list.

How to request a new feature (recipes):
- "Add a toggle to <Category> for frontmatter `<prop>`": add a `toggle` Note Action to that category's list, with `resolveTarget` returning the note when applicable, `get` reading `frontmatter.<prop>`, `set` writing it. It will appear as a checked menu item and a panel checkbox automatically.
- "Add a button to <Category> that runs <command>": add a `command` Note Action with `run`. It appears as a menu item and a panel button.
- "Add a choice to <Category> for `<prop>` with options X/Y/Z": add a `choice` Note Action with `options`, `get`, `set`. It appears as a submenu and a panel choice control.
- "Add a link/metadata display to <Category> for `<prop>`": add a `link` Note Action with `get` returning a string or string array (wikilinks become clickable). Use `surfaces: ["panel"]` and `panelPlacement: "meta"`. Renders as label + text/link(s) in the metadata row.
- To change how a kind renders everywhere, edit the kind's renderer in the file menu (`renderMenuAction`) and/or the panel (`renderPanelAction` in `src/note-context-panel/actions-area.ts`).

Notes:
- `resolveTarget` returning `null` hides the action entirely (use for applicability like "only rateable releases").
- `when` is an additional visibility gate evaluated after target resolution.
- `enabled` (command only) shows the item disabled rather than hiding it.
- `panelPlacement` controls where the action renders in the note context panel:
  - `"header"`: top bar, symbol-only (icon + tooltip, no text label).
  - `"meta"` (default): metadata row, label + actionable value (controls-style).
- The note context panel has two zones: a top bar (header, symbol-only actions) and a metadata row below (label + actionable value). Task's status/priority stay in the top bar and Epic in the metadata row; Music actions split accordingly (commands in the top bar, Rating/Grower/For Focus in the metadata row).
- The universal `rating` action is global/meta and resolves its target per context (rateable release when applicable, otherwise the note itself), so every non-template markdown note gets a top-level "Rate" menu item and a metadata-row choice control.
- New panel-only areas are not needed: header actions and metadata actions are rendered into the existing header/metadata zones by `createNoteContextPanel`.
