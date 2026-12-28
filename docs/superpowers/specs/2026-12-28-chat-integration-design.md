# 메신저 연동 설계: Discord 로 제안받고 승인하기 (2026-12-28)

## 왜

사용자는 ARCHIVE 를 잘 열지 않는다. 본인이 말한 이유는 셋이다.

- 할 일을 직접 추가하는 게 귀찮다.
- 회고 작성과 할 일 확인을 계속 까먹는다.
- AI 가 웹사이트 안에 있어서 말을 걸기 애매하다.

그래서 사용자가 제일 자주 보는 Discord 로 ARCHIVE 가 먼저 찾아간다. AI 가 할 일과 회고 초안을 제안하고,
사용자가 버튼을 누르면 서비스에 바로 반영된다.

**성공:** 앱을 열지 않은 날에도 Discord 에서 버튼 한두 번으로 할 일과 회고가 남는다.

## 사용자가 정한 것

- Discord 를 먼저 쓴다. 연동 화면에서 Discord 와 Slack 을 추가할 수 있게 한다.
- Discord 에서 AI 가 할 일을 제안하고, 승인하면 서비스에 바로 반영된다.
- 답하는 방식은 버튼과 입력창이다(자유 대화 아님).
- 백엔드는 별도 세션에 맡겨 진행한다.

아래의 나머지는 모두 설계자가 정한 것이며 바꿀 수 있다.

## 검토한 방식

| 방식 | 장단점 | 결론 |
|---|---|---|
| 버튼과 입력창 (HTTP interactions) | 기존 API 서버에 주소 하나 추가. 자유 답장은 못 받음 | **선택** |
| 자유 대화 (Gateway) | 말로 답할 수 있음. 상시 연결 프로세스와 답장마다 AI 비용 | 나중에 얹을 수 있음 |
| 웹훅 알림만 | 가장 쉬움. Discord 안에서 승인할 수 없음 | 제외 |

## 범위

**1단계(이번):** Discord 연결, 매일 제안 메시지, 승인·직접 추가·넘기기·되돌리기, 앱 화면 즉시 갱신.

**2단계:** Slack. 이번에는 연동 화면에 "준비 중" 카드만 두고, 서버 구조는 provider 를 바꿔 끼울 수 있게 한다.

**하지 않음:** 자유 대화, 서버 채널에 올리기(DM 만), 삭제·GitHub push·태그 변경 같은 제안을 Discord 로 보내기,
기존 앱 알림 전부를 Discord 로 복제하기.

**실패로 보는 것:** 하루에 여러 번 울려 음소거하게 되는 것, 승인하지 않은 내용이 저장되는 것,
다른 Discord 사용자가 내 데이터를 바꿀 수 있는 것.

## 동작

```
ARCHIVE                                          21:30
오늘 커밋 4개를 확인했어요. 이렇게 할까요?

할 일 추가
 1. PR 리뷰 · 내일
 2. 배포 확인 · 내일 10:00
오늘 회고 초안
 > 반복 할 일 수정 오류를 고쳤다. …

[모두 승인] [골라서 승인] [직접 추가] [넘기기]
```

- **시각:** 하루 한 번, 사용자가 정한 시각(기본 21:30, 사용자 시간대). 기존 `dispatch_ai_schedules` 와 같은
  5분 작업과 조건부 UPDATE 선점으로 하루 한 번만 보낸다. 사용자가 켜고 끌 수 있다.
- **만들기:** 기존 AI 차례(`run_ai_turn`)를 고정 프롬프트로 돌린다. 그날 할 일, 커밋, 회고 유무를 읽고
  제안 종류는 `add`, `move`, `retro_draft` 만 허용한다. 이미 있는 할 일과 이미 쓴 회고는 다시 제안하지 않는다.
- **제안이 없을 때:** 남은 할 일 수와 `[직접 추가]` 만 있는 짧은 메시지를 보낸다.
- **AI 사용량을 넘었거나 AI 가 실패했을 때:** 위와 같은 짧은 메시지를 보낸다. 까먹지 않게 하는 게 목적이므로 침묵하지 않는다.
- **방해 금지 시간:** 겹치면 끝난 뒤에 보낸다.
- **모두 승인:** 메시지에 실린 제안을 모두 적용한다. 제안마다 따로 적용하고, 실패한 것은 이유를 메시지에 적는다.
- **골라서 승인:** 항목 선택 메뉴를 본인에게 보이고, 고른 것만 적용한다.
- **직접 추가:** 입력창(제목, 날짜). 날짜는 비우면 내일이다. AI 를 거치지 않고 할 일을 바로 만든다.
- **넘기기:** 제안을 넘김으로 바꾼다.
- **처리 뒤:** 원래 메시지를 결과로 바꾸고 버튼을 없앤다. 되돌릴 수 있으면 `[되돌리기]` 를 둔다.
- 메시지는 사용자 언어 설정을 따른다(기존 알림처럼 ko, 그 밖은 en).

### 외부 데이터를 읽은 제안의 확인

예약 실행에서 나온 제안은 지금 규칙으로 전부 `confirmRequired` 다. 앱은 경고와 항목을 보여 준 뒤 한 번 더 확인받는다.
Discord 에서는 적용할 내용이 메시지에 다 보인다는 점을 이용해 이렇게 나눈다.

- 읽은 외부 출처가 없거나 커밋(`github`, `ai_commit`)뿐이고 `flagged` 가 0 이면: 버튼 한 번으로 적용한다.
- 그 밖(초대 일정, 가린 데이터 등)이면: 메시지에 경고를 싣고, 누르면 `[확인하고 적용]` 을 한 번 더 받는다.
- 메시지 길이 때문에 잘린 항목이 있으면 잘렸다고 적고 앱에서 보기 링크를 준다. 잘린 회고 초안은 한 번에 적용하지 않고
  확인을 한 번 더 받는다.

앱(`POST /ai/proposals/{id}/apply`)의 규칙은 바꾸지 않는다.

## API 계약 (FE 와 BE 가 함께 지킨다)

모두 `/api/v1`, 인증 필요(표시한 것 제외), 기존 `ApiResponse` 봉투와 camelCase.

`provider` 는 `discord | slack`.

```
GET    /chat/connections            → ChatConnectionResponse[]  (항상 discord, slack 순으로 둘 다)
POST   /chat/{provider}/connect/init → { authorizeUrl }
GET    /chat/{provider}/callback     (인증 없음) 팝업 HTML
PATCH  /chat/{provider}              { dailyEnabled?, dailyAt? } → ChatConnectionResponse
POST   /chat/{provider}/send-now     → 202  오늘 제안을 지금 받아 보기
DELETE /chat/{provider}              연결 해제
POST   /chat/discord/interactions    (인증 없음, Ed25519 서명 검증)
```

```
ChatConnectionResponse {
  provider: "discord" | "slack"
  available: boolean          // 서버에 이 메신저 설정이 있는지. slack 은 이번엔 항상 false
  connected: boolean
  status: "off" | "ok" | "blocked"   // blocked = 연결했지만 DM 을 보낼 수 없음
  accountName: string | null
  dailyEnabled: boolean       // 기본 true
  dailyAt: string             // "HH:MM", 기본 "21:30"
  lastSentAt: string | null
}
```

콜백 postMessage 는 캘린더와 같은 방식이다(`frontend_url` origin 으로만).

```
{ type: "chat_connected", provider }
{ type: "chat_error", provider, error }
```

오류 코드: `CHAT_PROVIDER_UNAVAILABLE`(503), `CHAT_NOT_CONNECTED`(404), `CHAT_ACCOUNT_ALREADY_LINKED`(409, 다른
ARCHIVE 계정에 연결된 Discord), `CHAT_OAUTH_FAILED`(502), `CHAT_DELIVERY_BLOCKED`(409),
`CHAT_SEND_RATE_LIMITED`(429, `send-now` 남용).

### 화면 갱신 이벤트

Discord 에서 적용·추가·되돌리면 기존 `notifications:{user_id}` 채널로 아래를 보낸다. **커밋한 뒤에** 보낸다.
`id` 를 넣지 않는다: 지금 배포된 FE 는 `id` 가 없는 이벤트를 무시하므로 어느 쪽을 먼저 배포해도 안전하다.

```
{ "resource": "changed", "dateKeys": ["2026-12-29"], "todoIds": ["…"], "entryIds": ["…"] }
```

## 보안

- interactions 요청은 원문 바이트로 서명을 검증하고, 틀리면 401. 오래된 timestamp 도 거절한다.
- 버튼을 누른 Discord 사용자 id 가 그 메시지를 받은 연결의 사용자와 같아야 한다.
- 버튼의 `custom_id` 에는 서버가 저장한 배달 id 만 넣는다. 사용자 id 나 내용은 넣지 않는다.
- 두 번 누르거나 Discord 가 다시 보내도 한 번만 적용한다.
- OAuth `state` 는 캘린더 연결처럼 한 번만 쓰는 값으로 둔다. Discord 토큰은 신원 확인 뒤 저장하지 않는다.
- 봇 토큰과 secret 은 환경 변수로만 받고, 로그에 남기지 않는다.
- 메시지의 AI 글은 멘션(`@everyone` 등)이 울리지 않게 하고(`allowed_mentions` 비움) 링크를 만들지 않는다.
- 계정 삭제와 연결 해제 때 연결과 배달 기록을 지운다.

## 확인이 필요한 외부 사실

- 사용자 설치 앱이 공통 서버 없이도 먼저 DM 을 보낼 수 있는지 공식 문서에서 확인하지 못했다. BE 가 구현 전에 확인한다.
  안 되면 연결 직후의 인사 메시지가 실패하고 `status: blocked` 가 된다. FE 는 이 상태의 안내를 갖춘다.
- 실제 Discord 앱(Application ID, Public Key, Bot Token, Client Secret) 등록은 사용자만 할 수 있다.
  키가 없으면 `available: false` 로 두고 나머지 서비스는 정상 동작한다.

## FE

- 설정 > 연동에 Discord, Slack 카드를 더한다. Slack 은 "준비 중"이고 누를 수 없다.
- Discord 가 연결되면 카드 아래에 매일 제안 켜기, 받을 시각, 지금 받아 보기를 둔다.
- 이미 있는 팝업 연결 흐름, 카드, 줄 컴포넌트를 재사용한다. 데모 모드는 서버를 부르지 않는다.
- `resource: "changed"` 이벤트를 받으면 해당 할 일과 회고를 다시 읽는다.

## 만드는 사람에게 맡기는 것

테이블 모양, 모듈 이름, 고정 프롬프트 문구, Discord 메시지 컴포넌트 구성, 재시도 간격.
