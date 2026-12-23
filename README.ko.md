# cafe24-codex-kit

[![npm version](https://img.shields.io/npm/v/cafe24-codex-kit)](https://www.npmjs.com/package/cafe24-codex-kit)
[![CI](https://github.com/kemp-lee/cafe24-codex-kit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kemp-lee/cafe24-codex-kit/actions/workflows/ci.yml)
![Node 18+](https://img.shields.io/badge/node-%3E%3D18-276749)
[![MIT](https://img.shields.io/badge/license-MIT-222)](LICENSE)

[English](README.md) · [조사 자료](docs/research.md) · [기여 안내](CONTRIBUTING.md)

카페24 스마트디자인 스킨에서 끊긴 파일 경로를 찾고, 공유 파일을 바꾼 뒤 어떤 화면을 다시 확인해야 하는지 보여 줍니다.

```sh
npx cafe24-codex-kit check ./skin
```

![예제에서 오류 2건과 경고 4건을 검출합니다. base.css를 바꾸면 홈, 공통 레이아웃, 상품 상세가 미리보기 목록에 표시됩니다.](docs/demo.svg)

`./skin`에 스킨 최상위 폴더 경로를 넣으세요. Node.js 18 이상이 필요합니다. 검사기는 추가 의존성 없이 오프라인에서 동작합니다.

카페24는 `<!--@import(./price.html)-->`처럼 HTML 주석 안에서 파일을 불러옵니다. 가격 파일을 옮기고 경로를 그대로 두면 HTML 문법 검사를 통과해도 상품 상세 화면에서 가격이 빠질 수 있습니다.

## 명령어

| 명령어 | 용도 |
| --- | --- |
| `init [dir]` | AGENTS.md, .gitignore, .cafe24-lint.json을 만듭니다. 기존 파일은 유지합니다. |
| `check [dir] [--json]` | 경로, 모듈 속성, 중복 로드, 주석, 인코딩, 메타 태그를 검사하고 줄 번호와 수정 방법을 알려 줍니다. |
| `diff-map BASE TARGET [--json]` | 두 폴더를 비교해 추가·삭제·수정한 파일과 그 영향을 받는 템플릿을 보여 줍니다. |

## 예제 실행

저장소를 내려받은 뒤 루트 폴더에서 실행하세요. 합성 스킨에는 가격 파일 누락과 빈 모듈 속성이 있어 오류 2건, 경고 4건과 종료 코드 1이 나오는 것이 정상입니다.

```sh
node bin/cafe24-codex-kit.js check examples/sample-skin
```

<details>
<summary>check 출력 보기</summary>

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

아래 명령은 macOS와 Linux에서 예제 복사본의 CSS만 바꿔 비교합니다.

```sh
work=$(mktemp -d)
cp -R examples/sample-skin "$work/after"
echo 'body { color: #333; }' > "$work/after/css/base.css"
node bin/cafe24-codex-kit.js diff-map examples/sample-skin "$work/after"
```

<details>
<summary>diff-map 출력 보기</summary>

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

홈은 공통 레이아웃을 통해 스타일시트를 불러오고 상품 상세는 같은 파일을 직접 참조합니다. `diff-map`은 변경 전후의 정적 참조를 따라갑니다. CSS 내부 참조와 실행 중 생성되는 경로는 추적하지 않습니다.

## 설정과 종료 코드

[설정 예시](README.md#configuration)의 `requiredModules`에 페이지별 필수 모듈을 지정하세요. 외부에서 제공하는 폴더는 `ignore`에 `web/upload`처럼 지정할 수 있습니다.

`check`는 통과하면 0, 설정한 오류 기준에 도달하면 1, 실행에 실패하면 2를 반환합니다. `diff-map`은 변경 파일이 있어도 비교를 마치면 0을 반환합니다. 두 명령 모두 `--json`을 지원합니다.

스킨을 업로드하거나 서버에서 렌더링하지 않습니다. 배포 전에는 테스트 스킨에서 상품, 로그인, 주문 화면을 직접 확인하세요.
