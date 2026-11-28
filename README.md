# J.A.R.V.I.S. HUD

날씨, 일정, 프로젝트와 AI 명령을 한 화면에서 쓰는 정적 HUD입니다. HTML, CSS, ES 모듈을 저장소 루트에서 그대로 서빙합니다.

## 열기

저장소 루트에서 `python3 -m http.server 8000`을 실행하고 [http://localhost:8000](http://localhost:8000/)을 엽니다. GitHub Pages에서는 저장소 루트를 게시 대상으로 사용합니다. 카메라, 마이크, 위치 기능은 HTTPS 또는 localhost에서 사용합니다. 지원 브라우저에서는 브라우저 메뉴에서 홈 화면에 추가하거나 앱으로 설치할 수 있습니다. 첫 로드 후 오프라인에서도 기본 화면과 저장된 목록을 열 수 있습니다.

## 조작

- 위젯 헤더를 끌어서 순서를 바꾸세요. 화살표 버튼은 접거나 펼칩니다. 헤더를 길게 누르거나 메뉴 버튼을 누르면 위치와 접힘 상태를 조정할 수 있습니다.
- 코어에서 좌우 스와이프하거나 화살표 버튼으로 위젯을 선택하세요. 카메라를 켠 뒤 편 손을 약 0.6초 유지하면 선택 위젯이 열립니다. 엄지와 검지로 위젯을 잡고 이동한 뒤 손가락을 펴서 놓으세요. 빠른 좌우 스와이프는 위젯 그룹을 전환합니다.
- 명령 바에서 `날씨`, `일정`, `전체 정리`, `초기화`를 실행할 수 있습니다. 브라우저에서 음성 인식을 지원하면 마이크 버튼으로 같은 명령을 말할 수 있습니다.
- 기본 날씨 도시는 김해입니다. 날씨 위젯에서 도시 이름을 검색해 결과를 선택하거나 **내 위치**를 누르세요. 이 선택은 기기에 저장됩니다. 앱의 초기 기본값은 `assets/js/state.js`의 `defaultCity`에 있습니다.

## AI 연결

연결 설정에서 프로바이더, 모델 및 API 키를 입력하세요. OpenRouter / OmniRoute는 사용자 지정 Base URL도 받습니다. URL은 HTTPS를 사용하세요. 로컬에서 실행하는 게이트웨이는 루프백 HTTP도 지원합니다. 게이트웨이가 브라우저의 Origin에 대해 CORS를 허용해야 합니다. OpenAI와 Gemini는 각각 공식 API 주소로 요청합니다. PRD의 Gemini 기본 모델인 Gemini 2.0 Flash는 [Google 지원이 종료](https://ai.google.dev/gemini-api/docs/deprecations)되었습니다. Gemini를 실제로 사용하려면 계정에서 제공하는 모델 ID를 입력하세요.

주소창에 넣는 예시입니다. `YOUR_API_KEY`를 URL 인코딩한 자신의 키로 바꾸고 직접 열어 주세요.

```text
https://re100geek.github.io/jarvis-hud/#provider=openrouter&key=YOUR_API_KEY&baseUrl=https%3A%2F%2Fopenrouter.ai%2Fapi%2Fv1&model=openrouter%2Fauto
```

`provider`는 `openrouter`, `omniroute`, `openai`, `gemini`를 받습니다. `baseUrl`과 `model`을 생략하면 기본값을 사용합니다. 앱은 해시를 지우고 연결 설정을 브라우저의 localStorage에 저장합니다. 키가 든 링크는 개인 기기의 주소창에서만 열고, 신뢰하는 게이트웨이 주소를 사용하세요. 실제 API 연결은 **연결 테스트** 또는 질문으로 확인할 수 있습니다. 키를 지우려면 **연결 해제**를 누르세요. 브라우저는 같은 출처의 페이지에서 localStorage를 공유하므로, 해당 출처의 페이지를 신뢰할 수 있을 때만 키를 저장하세요.

[요구사항](PRD.md) · [검증 결과](CHECKLIST.md)
