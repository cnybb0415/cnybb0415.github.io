# TALK 파스텔 스킨 · 비서 아바타 4종 — 붙이는 방법

감이 · 2026-12-05 · 브랜치 `gami/talk-skin-20261205`

## 들어 있는 것

| 파일 | 내용 |
| --- | --- |
| `skin/pastel-skin.css` | 파스텔 채팅 스킨 (토큰 교체 + 말풍선·아바타·입력창 다듬기) |
| `skin/avatars/avatar_{claude,gyuri,gpt,gami}.png` | 원본 512×512 투명 PNG (원형) |
| `skin/avatars/avatar_{claude,gyuri,gpt,gami}_128.png` | 앱 표시용 128×128 (한 장 15KB, 52px 자리에 2배) |
| `skin/avatar-map.js` | `TALK_AV(id)` — id(`claude`·`gyuri`·`gpt`·`gami`)를 그림으로 |
| `skin/preview/00_아바타4종_미리보기.png` | 아바타 4종 + 크기별 확인 + 팔레트 |
| `skin/preview/01_TALK_파스텔스킨_시안.png` | 스킨 적용 화면 시안 (폰 목업) |
| `skin/talk-skin-preview.html` | 실제 CSS로 만든 정적 미리보기 페이지 |

## 붙이는 순서 (3단계, 되돌리기 쉬움)

### 1. `hub/index.html` — 두 줄 추가

`hub.css` 링크 **바로 다음 줄**에 스킨, `hub.js` **앞**에 아바타 스크립트.
(지금 index.html은 `?v=6` 캐시 방지가 붙어 있어요. 새 파일은 `?v=1`부터, 나중에 고칠 때 번호만 올리면 됩니다. CSP는 `'self'`라 그대로 동작합니다.)

```html
<link rel="stylesheet" href="hub.css?v=6" />
<link rel="stylesheet" href="skin/pastel-skin.css?v=1" />   <!-- 추가 -->

<script src="skin/avatar-map.js?v=1"></script>               <!-- 추가: hub.js 앞 -->
<script src="hub.js?v=6"></script>
```

### 2. `hub/hub.js` — 말풍선 아바타 한 줄만 교체

`renderMsgs` 안의 이 부분을 찾아서

```js
'<div class="av" aria-hidden="true">' + esc(p.emoji) + '</div>'
```

이렇게 바꿉니다.

```js
'<div class="av" aria-hidden="true">' + (TALK_AV(m.from) || esc(p.emoji)) + '</div>'
```

- `m.from`은 이미 그 줄 위에서 `BUBBLE[m.from]`으로 쓰고 있는 값이라 그대로 동작합니다.
- 그림이 없는 id(연동·나영 등)는 `TALK_AV`가 빈 문자열을 돌려주므로 **기존 이모지가 그대로** 나옵니다.
- 톡방 목록의 동그라미(`.rl-av`)는 방 아이콘이라 손대지 않았습니다. 방 아이콘까지 바꾸려면 말해 주세요.

### 3. 확인

- `hub/` 페이지에서 채팅 탭 → 말풍선마다 비서 그림이 뜨는지
- 브라우저 캐시 때문에 안 보이면 강력 새로고침 (삼성 인터넷: 설정 → 캐시 삭제)
- 스킨만 빼고 보고 싶으면 1번의 `pastel-skin.css` 줄만 지우면 원래 색으로 돌아갑니다.

## 바뀌는 토큰 (기존 → 스킨)

| 토큰 | 기존 | 스킨 | 쓰이는 곳 |
| --- | --- | --- | --- |
| `--bg` | `#FFF7F9` | `#FDF9F6` | 화면 바탕(크림) |
| `--line` | `#F1CEDB` | `#EFD9DE` | 카드·입력창 테두리 |
| `--pink` | `#F3C4D2` | `#F2C6D3` | 아이콘·탭 |
| `--pink-soft` | `#FBE6EC` | `#FBE8ED` | 선택된 탭·칸 |
| `--rose` | `#B57A8C` | `#B4778A` | 강조 글씨 |
| `--sub` | `#8E8790` | `#938B92` | 보조 글씨 |
| `--chip` / `--chip-ink` | `#E4ECF7` / `#5E7698` | `#E6EDF8` / `#5D7495` | 건수 칩 |
| `--c1..c4` | `#FFFCF7` `#FBF5F9` `#F6F3FC` `#EEF3FC` | `#FFFDF9` `#FCF6F8` `#F7F4FD` `#F1F5FC` | 카드 4색 |
| `--b-claude` | `#E7E1F7` | `#EDE7FA` | 클로드 말풍선(라벤더) |
| `--b-gyuri` | `#FBF2D9` | `#FBF1D5` | 귤이 말풍선(버터) |
| `--b-gpt` | `#E1F1EA` | `#DFF0E7` | 지피티 말풍선(민트) |
| `--b-gami` | `#FCE5D9` | `#FCE3DA` | 감이 말풍선(피치) |

토큰 말고 손댄 것은 네 가지뿐입니다.
말풍선 모서리 26px → 20px · 아바타에 흰 테두리+얇은 링 · 입력창 테두리 대신 옅은 그림자 · 바탕에 아주 옅은 세로 그라데이션.

## 아바타 메모

- 네 명 모두 **기존 캐릭터를 따라 그리지 않은** 새 그림입니다. 이름에서 온 소재만 씁니다.
  - 귤이 = 아프리콧 귤 (자료·정리) / 감이 = 블러시 감 (총괄·실행)
  - 클로드 = 라벤더 말풍선 (제작·코딩) / 지피티 = 민트 돋보기 (조사·요약)
- 512px 원본은 크게 쓰는 자리(프로필·공유 카드)용, 앱 안에서는 `_128`을 쓰면 됩니다.
- 색은 스킨의 말풍선 색과 같은 계열로 맞췄습니다.

## 배포

`main` 병합·배포는 나영 님 승인 뒤 클로드가 합니다. 병합되면 미리보기는
`https://cnybb0415.github.io/hub/skin/talk-skin-preview.html` 에서 열립니다.
