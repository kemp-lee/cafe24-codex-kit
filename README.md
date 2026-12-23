# cafe24-codex-kit

[![npm version](https://img.shields.io/npm/v/cafe24-codex-kit)](https://www.npmjs.com/package/cafe24-codex-kit)
[![CI](https://github.com/kemp-lee/cafe24-codex-kit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kemp-lee/cafe24-codex-kit/actions/workflows/ci.yml)
![Node 18+](https://img.shields.io/badge/node-%3E%3D18-276749)
[![MIT](https://img.shields.io/badge/license-MIT-222)](LICENSE)

[한국어](README.ko.md) · [Research](docs/research.md) · [Contribute](CONTRIBUTING.md)

Find broken Cafe24 Smart Design imports and see which storefront pages to preview after a shared file changes.

```sh
npx cafe24-codex-kit check ./skin
```

![The sample check reports 2 errors and 4 warnings. Changing base.css affects the home page, layout and product detail page.](docs/demo.svg)

Replace `./skin` with your skin root. The scanner runs offline with zero runtime dependencies.

A product page can still be valid HTML after an editor moves `price.html`. Cafe24 loads that fragment through `<!--@import(./price.html)-->`, which looks like a comment to most HTML tools.

## Try the sample from a checkout

```sh
node bin/cafe24-codex-kit.js check examples/sample-skin
```

The sample has a missing price fragment and an empty module attribute. Expect 2 errors, 4 warnings and exit code 1.

<details>
<summary>Show check output</summary>

```text
js/shop.js:1  warning  debug  Review this debug marker before release.
layout/basic/layout.html:1  warning  meta  Add a nonempty og:image meta tag.
layout/basic/layout.html:4  warning  zoom  Allow pinch zoom. Remove viewport scale restrictions.
order/basket.html:1  error  module-format  Use one quoted module such as module="product_detail".
product/detail.html:2  error  missing-path  Restore product/price.html or correct the path.
product/detail.html:4  warning  duplicate  Remove repeated @css for css/base.css.
8 files | 2 errors | 4 warnings
```

</details>

| Command | What it does |
| --- | --- |
| `init [dir]` | Creates AGENTS.md, .gitignore and .cafe24-lint.json. Keeps existing files intact. |
| `check [dir] [--json]` | Reports file, line, severity, rule and repair tip. Defaults to the working directory. |
| `diff-map BASE TARGET [--json]` | Compares file contents by top-level folder, including binary assets. Lists changed files and unchanged templates that reference them. |

## Find pages affected by a change

Try one CSS edit without touching the original sample (macOS or Linux).

```sh
work=$(mktemp -d)
cp -R examples/sample-skin "$work/after"
echo 'body { color: #333; }' > "$work/after/css/base.css"
node bin/cafe24-codex-kit.js diff-map examples/sample-skin "$work/after"
```

<details>
<summary>Show diff-map output</summary>

```text
+0 added  -0 deleted  ~1 modified
css/ +0 -0 ~1
  modified css/base.css
Unchanged templates to preview
  index.html
  layout/basic/layout.html
  product/detail.html
```

</details>

The home page inherits the stylesheet through the layout. The product page also references it directly. The map follows static links in both snapshots, including deleted files. Runtime links and CSS imports can affect other pages. Still preview critical flows.

## Rules and limits

- Checks the shape of `@layout`, `@import`, `@css`, `@js` and `@define`, nearby spelling errors, missing local files and repeated JS/CSS directives per template. `@define` arguments are opaque.
- Checks quoted module IDs such as `product_detail`. An `xans-` class without a module is a hint. Declare required modules to detect removals reliably.
- Reports unclosed comments, unpaired script/style tags, UTF-8 errors, BOM and literal debug markers (including strings and comments).
- Checks local `@layout` targets, layout/main templates under layout/ and standalone index pages with a head for og:title, og:image and viewport. Zoom restrictions and missing metadata are warnings.
- Scans HTML/HTM, CSS and JS/MJS/CJS. Skips symlinks, .git, node_modules and .DS_Store. No rendering, uploading or module registry lookup. Always preview a test skin.

### Which links count?

The skin root anchors `/`. Other paths resolve beside the source template. Queries and fragments are stripped, so different cache keys on the same local asset count as duplicates. Exact repeated remote JS/CSS directives are flagged without fetching the URL. The scanner checks directives, common media and script sources, video posters, stylesheet, icon and preload links, and explicit relative links to HTML, CSS, JS, PDF or common image files. File existence checks skip URLs with schemes, protocol-relative URLs, dynamic substitutions, root-relative navigation routes and srcset. It does not parse CSS or JavaScript dependencies.

This is a source scanner, not a browser. It checks module shape, not registry membership or variable scope. A removed attribute leaves no reliable trace in plain HTML. For known pages, configure the expected module IDs below. For vocabulary checks, see [cafe24-smart-design](https://github.com/kimyoungwopo/cafe24-smart-design).

## Configuration

Optional `.cafe24-lint.json` in the scan root. Use exact, case-sensitive paths with forward slashes. Nonempty entries replace automatic entry detection. Use `ignore` for a file or subtree such as `web/upload` served by the platform. It also skips references into that subtree. No globs or trailing slashes.

```json
{
  "entries": ["layout/basic/layout.html"],
  "requiredModules": { "product/detail.html": ["product_detail"] },
  "ignore": ["vendor"],
  "failOn": "error"
}
```

Exit **0** means the gate passed, **1** means findings reached the threshold (set `failOn` to `warning` for strict checks), **2** means usage, config or I/O failed. JSON reports go to stdout and operational errors to stderr. Diff reports exit 0 even when files changed. Diff compares both trees independently of lint configuration.

## Review a change with Codex

Run `init` once at the skin root. If AGENTS.md already exists, merge the guidance manually. Capture `check --json` before and after each change. Ask the agent to explain new diagnostics and use `diff-map` to build the preview list. No account or AI service is required.

```sh
node bin/cafe24-codex-kit.js check examples/sample-skin --json > report.json
```

The sample intentionally exits 1. The report includes `files`, `errors`, `warnings`, `failed` and `diagnostics`. Each finding has a stable rule ID and a 1-based source line. Missing file-level requirements point to line 1. Keep reports private if filenames are sensitive.

## Roadmap and good first issues

- Add synthetic examples of multilingual mobile layouts.
- Explore editor diagnostics and optional registry integration.

To take a **good first issue**, start with one reproducible false positive and its expected output. See [contributing](CONTRIBUTING.md). MIT. Independent of Cafe24 and OpenAI.
