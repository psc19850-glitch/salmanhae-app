# 살만해? 보안: 금고 지기

에이전트가 사이트에 로그인하거나 가입할 때, **내가 등록한 휴대폰(최대 3대)의 지문 승인이 있어야만** Bitwarden 값을 꺼내 브라우저에 채우는 프로그램입니다. 에이전트는 "채워 줘"라고 부탁만 할 수 있고, 돌려받는 건 `filled`, `denied` 같은 상태뿐입니다.

설계 문서: [지문 승인 자동입력 직접 만들기 설계안](https://claude.ai/artifact/31e7Huo3WWuvXeXqhBFSUU)

## 어떻게 동작하나

```
에이전트(Claude Code) ──fill_login("example.com")──▶ 금고 지기 (이 PC, localhost)
                                                     │ 1. 승인 창 열기
                                                     ▼
                                    PC Chrome 승인 페이지 ──▶ 휴대폰 지문 (패스키)
                                                     │ 2. 서명 + PRF 열쇠 확인
                                                     ▼
                         잠가 둔 마스터 비밀번호 풀기 → bw unlock → 그 사이트 항목만 꺼내기 → bw lock
                                                     │ 3. 값 전달
                                                     ▼
                         native messaging 호스트 → Chrome 확장 → 지금 탭이 그 사이트일 때만 채움
                                                     │ 4. 상태만
에이전트 ◀──────────────── {"status":"filled"} ───────┘
```

- **기기 등록**: Bitwarden에는 없는 기능이라 여기서 만듭니다. 처음 등록할 때 마스터 비밀번호를 한 번 입력하면, 휴대폰 패스키의 PRF 기능에서 나온 열쇠로 마스터 비밀번호를 잠가 이 PC에 저장합니다(기기마다 따로). 그다음부터는 지문만 대면 됩니다.
- **등록 안 된 기기**: 열쇠가 없어서 금고를 열 수 없습니다. 지문(사용자 확인) 없이 누른 승인, 다른 사이트 탭, 한 번 쓴 승인은 모두 거절됩니다.
- **기기 변경**: 잃어버린 폰은 남은 등록 폰의 지문으로 지웁니다. 등록 폰을 모두 잃어버렸으면 마스터 비밀번호로 지우고 새로 등록합니다. **마스터 비밀번호는 종이 등 오프라인에 꼭 적어 두세요.** 유일한 복구 수단입니다.

## Windows 설치

1. **Node.js 22 이상**을 설치합니다.
2. **Bitwarden CLI**를 [공식 문서](https://bitwarden.com/help/cli/)대로 설치하고, 한 번 로그인해 둡니다(`bw login`).
   - CLI는 2단계 로그인 중 인증 앱, 이메일, YubiKey만 지원하고 FIDO2와 Duo는 지원하지 않습니다(같은 문서). 2단계 로그인을 켠다면 인증 앱이나 이메일 방식도 함께 켜 두세요.
   - npm으로 설치한 `bw.cmd`는 쓸 수 없습니다. 실행 파일(`bw.exe`) 경로를 아래 `SALMANHAE_BW_PATH`에 넣어 주세요.
3. 이 폴더에서 의존성을 설치합니다.
   ```
   cd security
   npm install
   ```
4. **휴대폰 등록** (PowerShell):
   ```
   $env:SALMANHAE_BW_PATH = "C:\경로\bw.exe"
   node src\main.js setup
   ```
   열린 페이지에서 휴대폰 이름과 마스터 비밀번호를 넣고 "등록 시작"을 누릅니다. Chrome 창에서 휴대폰을 선택해 QR 코드를 찍고, 휴대폰에서 지문을 두 번(패스키 만들기, 열쇠 만들기) 확인합니다.
5. **Chrome 확장 설치**:
   - `chrome://extensions` → 개발자 모드 켜기 → "압축해제된 확장 프로그램 로드" → `security\extension` 폴더 선택
   - 확장 ID를 복사해서 PowerShell에서 실행합니다.
   ```
   .\native-host\install-windows.ps1 -ExtensionId <확장 ID>
   ```
6. **Claude Code에 도구 연결** ([공식 문서](https://code.claude.com/docs/en/mcp)의 stdio 방식):
   ```
   claude mcp add --transport stdio --env SALMANHAE_BW_PATH=C:\경로\bw.exe salmanhae-vault -- node C:\경로\salmanhae-app\security\src\main.js
   ```

## 에이전트가 쓰는 도구

| 도구 | 하는 일 | 돌려주는 것 |
| --- | --- | --- |
| `fill_login(site, item_name?)` | 지문 승인 후 그 사이트 로그인 항목을 지금 탭에 채움 | 상태만 |
| `fill_signup(site)` | 지문 승인 후 새 비밀번호를 만들어 Bitwarden에 먼저 저장하고, 신원 항목(`살만해 신원`)의 이메일·이름·전화·주소와 함께 채움 | 상태만 |
| `list_devices()` | 등록된 휴대폰 이름과 날짜 | 이름, 날짜 |

기기 등록·삭제 도구는 일부러 없습니다. 사람만 `devices.html` 페이지에서 할 수 있습니다.

## 설정 (환경변수)

| 이름 | 기본값 | 뜻 |
| --- | --- | --- |
| `SALMANHAE_BW_PATH` | `bw` | Bitwarden CLI 실행 파일 경로 |
| `SALMANHAE_PORT` | `8765` | 승인 페이지 포트 (localhost 전용) |
| `SALMANHAE_DATA_DIR` | `%APPDATA%\salmanhae-security` | 기기 목록·연결 토큰 저장 위치 |
| `SALMANHAE_IDENTITY_ITEM` | `살만해 신원` | 회원가입 때 쓸 Bitwarden 신원 항목 이름 |

## 테스트

```
npm test
```

가짜 휴대폰(실제 WebAuthn 형식으로 서명하는 소프트웨어 인증기)과 가짜 Bitwarden으로 등록, 승인, 거절, 기기 3대 제한, 기기 삭제, native host 연결, 에이전트 도구 응답에 값이 섞이지 않는지를 확인합니다.

## 아직 확인하지 못한 것과 한계

- **실제 휴대폰에서 PRF가 되는지 확인하지 못했습니다.** Chromium 개발자는 휴대폰을 통한 방식(hybrid)에서도 PRF를 지원한다고 밝혔지만([출처](https://groups.google.com/a/chromium.org/g/blink-dev/c/iTNOgLwD2bI)), 같은 글에 Android Chrome에서 PRF 값이 안 나왔다는 보고도 있습니다. 등록 페이지에서 "PRF를 지원하지 않습니다"가 나오면 이 방식은 그 휴대폰에서 쓸 수 없습니다.
- Google 비밀번호 관리자에 저장된 패스키가 같은 계정의 다른 기기로 동기화되는지는 확인하지 못했습니다. 동기화된다면 "등록한 폰"과 같은 Google 계정의 다른 기기도 승인할 수 있습니다.
- 승인 창은 PC에 뜹니다. PC 앞에 없으면 승인할 수 없습니다.
- 비밀번호 칸은 Claude in Chrome이 보지 않도록 설계돼 있지만, 아이디·이메일·주소처럼 화면에 그대로 보이는 값은 에이전트에게 보일 수 있습니다([출처](https://support.claude.com/en/articles/12902428-use-claude-in-chrome-safely)).
- 금고를 여는 순간 마스터 비밀번호는 `bw` 프로세스의 환경변수로, 회원가입 때 새 항목은 `bw create item`의 명령줄 인자로 잠깐 전달됩니다. 같은 PC의 다른 프로그램이 그 순간을 엿볼 수 있다면 노출될 수 있습니다.
