# BE 작업 요청 — AI 글 표시 규칙을 "기본 서식만"으로 바꾸기 (2026-12-28)

AI 답변에 `**`, `##`, `- ` 같은 마크다운 기호가 글자 그대로 보였다. FE 가 AI 글을 모두 일반 텍스트로만
그렸기 때문이다. FE 는 이제 기본 서식과 표를 살려 그린다. 이미지·링크·HTML 을 막는 규칙은 그대로다.
**아래 블록을 그대로 복사해 ARCHIVE-BE 작업 세션에 붙여넣으면 된다.**

줄 번호와 코드는 BE `main`(`e9be276`, 2026-12-17) 기준이다.

---

````
ARCHIVE 백엔드(이 저장소)에 AI 글 표시 규칙 변경을 맞추는 작업을 요청할게. 문서 두 곳과 시스템
프롬프트, 테스트만 바꾸면 되고 API 모양과 DB 는 바뀌지 않아.

## 배경 — FE 가 바꾼 것

- 지금까지 FE(ARCHIVE-FE)는 AI 글을 전부 일반 텍스트로 그려서 `**`, `##`, `|` 가 그대로 보였다.
- 이제 답(`delta`, 메시지 `content`), 제안 `summary`, 회고 본문(`content`), 지금 요약은 기본 서식만 살려 그린다.
  - 그리는 것: 굵게, 기울임, 코드(한 줄·블록), 제목, 목록(겹친 목록 포함), 인용, 구분선, 표(GFM 파이프 표)
  - 글자로만 보이는 것: 이미지, 링크, 주소, HTML. FE 는 `<a>`·`<img>` 를 만들지 않고
    `dangerouslySetInnerHTML` 도 쓰지 않으므로 원격 요청이 생기지 않는다.
- 계속 일반 텍스트인 것: 제안 항목 `title`, 회고 질문·보기(`interview`), 저장소·폴더·태그 이름,
  `toolCalls`, 회고 전후 비교.

## 할 일

1. `api.yaml` 설명 두 곳을 바꾼다.
   - `/ai/conversations/{conversation_id}/stream` 의 `delta` 설명(1815줄 근처)
     - 지금: `**FE 는 답을 일반 텍스트로만 그린다**(마크다운 이미지·HTML 렌더 금지).`
     - 변경: `**FE 는 답을 기본 서식(굵게·기울임·코드·제목·목록·인용·구분선·표)만 살려 그린다**(이미지·링크·HTML 렌더 금지).`
   - `AiProposalResponse.provenance` 설명 끝(5490줄 근처)
     - 지금: `FE 는 일반 텍스트로만 그린다.`
     - 변경: `FE 는 항목 제목은 일반 텍스트로, 요약·회고 본문은 기본 서식만 살려 그린다(이미지·링크·HTML 렌더 금지).`
2. `src/app/ai/application/services/agent.py` 의 `system_prompt` 규칙 목록에 답 형식을 한 줄 더한다.
   "Never put links or images…" 줄 바로 뒤가 좋다. 예:
   "- Format answers with light Markdown only when it helps: **bold**, short lists, `code`. "
   "Use a table only to compare several items, with at most 4 short columns. "
   "Never use HTML (including <br>); short answers should be plain sentences."
   - `<br>` 를 막는 이유: `clean_output` 이 HTML 태그를 지우므로 표 칸 안의 줄바꿈이 붙은 글자가 된다.
   - `_ANSWER_LENGTH`(short/normal/detail) 지시와 부딪치지 않게 한다. short 는 한두 문장 그대로다.
3. 테스트를 더한다(`test/test_ai_injection_defense.py`). `clean_output` 이 아래를 바꾸지 않아야 한다.
   (FE 가 `e9be276` 코드로 몇 가지를 돌려 봤을 때는 그대로 나왔다. 앞으로 깨지지 않게 막는 테스트다.)
   실패하면 그 서식이 깨지는 것이니 고치되, 4번의 방어는 약하게 하지 않는다.
   - `**"캐시"**를 먼저`, `## 제목`, 겹친 목록, `> 인용`, 코드 블록
   - `| 항목 | 값 |\n|:--|--:|\n| 캐시 | 60 |` (tainted True/False 둘 다)
   - 그리고 표 칸 안의 `![x](https://…)`, `[글자](https://…)`, `<img …>` 는 지금처럼 정리되어야 한다.

## 바꾸지 말 것

4. `clean_output` 의 방어(이미지·HTML·참조 정의·data/javascript URI 제거, 링크는 글자만, 오염된 차례의
   URL 숨김)는 그대로 둔다. FE 가 서식을 그리게 됐다고 느슨하게 하면 안 된다. 두 겹으로 막는 것이다.
5. 회고 질문(`interview`)과 항목 `title` 에는 서식을 넣지 않는다. FE 가 일반 텍스트로 그려 기호가 보인다.
6. 응답 필드, 이벤트 모양, 상태 코드는 바꾸지 않는다.

## 참고

- PR #39(AI 회고 인터뷰)가 아직 열려 있고 `api.yaml` 과 `agent.py` 를 함께 고친다. #39 의 작업 문서에도
  "전부 PlainText 로 그린다"는 옛 규칙이 있으니, #39 를 먼저 머지한 뒤 작업하거나 그 브랜치에 맞춰 충돌을 정리한다.
- 배포 순서는 상관없다. FE 는 서식이 있든 없든 그린다.

## 끝나면 알려 줄 것

- 바꾼 `api.yaml` 문구(FE 의 `my-app/api.yaml` 을 맞춘다), 시스템 프롬프트에 넣은 최종 문장, 테스트 결과.
- 이 요청과 실제 코드가 다르면 고치지 말고 먼저 알려 줘.
````

---

**반영(2026-12-28):** BE PR #41 이 위 내용대로 바꿨고, FE 의 `my-app/api.yaml` 도 같은 문구로 맞췄다.

알려진 제한(서버 정리 동작, 그대로 둔다): 코드 안의 꺾쇠(`List<String>`)나 `vec![1, 2]` 는 지워진다. 외부 데이터를
읽은 차례에는 `items.length/2` 같은 글도 `[링크 숨김]` 이 된다. FE 에서 고칠 수 없다.
