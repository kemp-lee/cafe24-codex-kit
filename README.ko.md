# cafe24-codex-kit

카페24 스마트디자인 스킨을 올리기 전에 끊긴 경로, 중복 로드, 모듈 속성, 주석과 메타 태그를 로컬에서 검사합니다. Node.js 18 이상이 필요합니다.

```sh
node bin/cafe24-codex-kit.js check examples/sample-skin
node bin/cafe24-codex-kit.js init ./skin
node bin/cafe24-codex-kit.js check ./skin --json
node bin/cafe24-codex-kit.js diff-map ./before ./skin
```

합성 예제는 오류 2건과 경고 4건이 있어 종료 코드 1이 정상입니다. 0은 통과, 2는 실행 실패입니다. init은 기존 파일을 유지합니다. 검사 경로는 스킨 루트입니다. 누락되면 안 되는 모듈은 [설정](README.md#configuration)의 requiredModules에 지정하세요. 업로드 기능은 없습니다. 배포 전 테스트 스킨에서 상품, 로그인, 주문 화면을 확인하세요.

공유 CSS 한 파일을 바꿔도 그 파일을 불러오는 레이아웃과 홈, 상품 상세를 함께 확인해야 합니다. diff-map은 두 폴더에서 정적 참조를 따라가며 변경하지 않은 화면도 따로 표시합니다. CSS 내부 참조와 실행 중 생성되는 경로는 추적하지 않습니다. 외부에서 제공되는 폴더는 ignore에 web/upload처럼 지정하세요.
