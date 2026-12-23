# Research notes · 2026-12-23

## What actually breaks

Cafe24's [Smart Design overview](https://developers.cafe24.com/design/front/smart) describes editable HTML and platform modules. These paths are conventions, not mandatory folders. No merchant files were collected.

| Area | Public evidence | Local check or review |
| --- | --- | --- |
| layout/ | [Integration example](https://developer.shoplive.cloud/web/live/shoplive-web-player-guide-en.html) and [community syntax guide](https://github.com/kimyoungwopo/cafe24-smart-design/blob/main/references/modifiers-and-syntax.md) | A layout can wrap many pages. Moving a shared header can break an import even when HTML parses. |
| css/, js/, product/ | [Official product detail](https://sdsupport.cafe24.com/module-m/product/detail.html), [CSS editor help](https://support.cafe24.com/hc/ko/articles/8466199568281) | Check root-relative asset directives, repeated loads and module spelling shape. Preserve nested modules. |
| member/, myshop/ | [Official login and guest order lookup](https://sdsupport.cafe24.com/module-m/member/login.html) | Preserve mixed-case module IDs and comment settings such as $orderDetailUrl. |
| order/ | [Order form](https://sdsupport.cafe24.com/product/일본어-주문서-작성/5708/), [checkout FAQ](https://support.cafe24.com/hc/ko/articles/17383940431257) | A checkout depends on configuration and scripts. Review basket and order result links in preview. |
| Product substitutions | [Official list example](https://sdsupport.cafe24.com/shop3/product/mobileトップページ/6105/category/159/display/1/) | Preserve `{$product_name}`, filters like `{$product_name_display|display}`, sequence suffixes, repeated rows and $count comments. |

`@layout` chooses a wrapper, `@import` includes a fragment, `@css` and `@js` point to resources. A removed closing parenthesis, renamed file or duplicated include is a useful static signal. I could not verify a general official grammar for `@define`. The kit only checks its comment, balanced parentheses and nonempty payload. A file-relative path is resolved from its source file as a local convention. Validate runtime behavior in a test skin. Metadata warnings are editorial checks, not platform requirements.

## Alternatives and the gap

Searched [GitHub for cafe24 lint](https://github.com/search?q=cafe24+lint&type=repositories), [Smart Design](https://github.com/search?q=cafe24+smart+design&type=repositories) and the [npm registry](https://registry.npmjs.org/-/v1/search?text=cafe24&size=200). Searches are a snapshot and can miss Korean names, unindexed projects or private tools.

- [cafe24-smart-design](https://github.com/kimyoungwopo/cafe24-smart-design#스킨-html-검사-cli) already has a CLI with JSON, strict mode and registry checks for module, variable and modifier names. Pair it with this kit for vocabulary coverage. The related [cafe24-guard-connect](https://www.npmjs.com/package/cafe24-guard-connect) connects a browser extension to Codex.
- [HTMLHint](https://github.com/htmlhint/HTMLHint) offers general HTML checks. A syntactically valid comment can point to a deleted fragment.
- A directory diff alone shows what changed. Reviewers also need to know which comments resolve locally and which pages depend on a changed file. That is the scope here. We found no reason to claim a first or exclusive implementation.

## Evidence boundary

The maintainer observed Cafe24 on 4 of 30 selected startup sites (13.3%). This small, nonrandom sample motivates the work. It cannot estimate market share or establish that a template defect caused slow loading. The CLI does not measure performance. All distributed examples are synthetic.
