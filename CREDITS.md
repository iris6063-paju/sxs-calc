# 출처 · 크레딧

## 게임

"Sword x Staff / 소드 x 스태프" 및 관련 명칭 · 수치의 권리는 각 권리자에게 있습니다. 이 도구는 팬이 만든 비공식 계산기이며 게임의 이미지 · 음악 · 텍스트 자산을 포함하지 않습니다.

## 전투 공식 · 수치 (커뮤니티 자료)

- **Purrwikimania** — https://www.purrwikimania.com/combat/
  피해 계산 순서, 속도(행동 간격), 치명 · 막기, 원소 배율, 레벨 보정, 팀 전투 규칙, 스킬 계수 · 레벨 기준표, 적 능력치 · 층 구성,
  몹 스킬과 몹 · 보스 비전(패시브) 71종의 설명(`tools/passives.mjs` 의 전투 모델과 한국어 번역 이름은 이 설명을 바탕으로 이 프로젝트에서 만든 것입니다),
  판타몬 19종의 지원 · 실체화 스킬 · 비전 설명과 품질별 수치(`/pets`; `tools/pets_fx.mjs` 의 전투 모델과 한국어 번역도 이 프로젝트에서 만든 것입니다).
  랭크 계열별 레벨 기준값(`/assets/rankbases.json`)과 비법 · 전투 스킬 고정 수치의 레벨 곡선(`/assets/curves.json`, 스킬 페이지의 품질 배율 · 곡선 번호)을 `tools/build_lvdata.mjs` 로 `js/lvdata.js` 에 옮겼습니다(수치만, 2026-12-07).
  실체화한 판타몬의 계승 비율 · 고정값 배율(`/assets/duel.json` 의 `pets`)도 `tools/build_petmat.mjs` 로 `js/petmat.js` 에 옮겼습니다(수치만, 2026-12-14).
  `js/gamedata.js` 의 수치는 이 사이트가 정리한 표에서 계산기에 필요한 부분(직업 18종의 전투스킬, 판타지아 등반 4개 지역)을 추려 변환한 것입니다.
- **Purrwikimania 레이드 보스 시뮬레이터 자료** — https://www.purrwikimania.com/combat/boss
  신수 6종 · 혼돈의 폭군의 몸체 크기(게임의 BodyRangeInfos: 4×4 / 5×5), 다단 히트 스킬의 타격 구역(HitCfg 칸 목록, `tools/hitparts.mjs`),
  큰 몸체의 규칙(가장 가까운 몸체 칸까지의 거리, 몸 전체가 들어가는 칸에만 서기, 넉백 · 끌어당김 면역), 넉백 방향 · 격돌 대미지 · 열상 중첩 · 행동 지연 · 턴 간격 순서, 대전 배치 구역(5×4칸, 1:1은 3×3칸)을 이 사이트의 시뮬레이터 자료(`assets/duel.json`)와 설명에서 확인했습니다.
  레이드 보스 · 신수의 레벨별 능력치 표(`/assets/boss/<스테이지>_<클래스>.json`, 35개)에서 랭크 계열별 몹 원소 마스터리 · 친화력 기준값(BaseElementMaster · BaseElementAdd)을 `tools/build_mobbase.mjs` 로 `js/mobbase.js` 에 옮겼습니다(수치만, 2026-12-22).
  혼돈 침공 레이드 보스 혼돈의 폭군과 신수 6종의 스킬 정의(타격 구역 · 계수 · 쿨다운 · 넉백 · 무작위 낙하 · 조건, `tools/bosskits.mjs`)와 비전의 트리거 계수 · 상태 수치, 몬스터 정의(`/assets/enemies/chaos_ci.json`)도 같은 자료에서 옮겼습니다. 수치만 옮겼고 코드는 쓰지 않았습니다(한 타씩 처리하는 실행 규칙은 이 사이트 시뮬레이터의 설명을 참고해 새로 작성).
  혼돈의 폭군 3D 모델은 게임 아이콘(`/assets/monsters/G_3803.png`, 저장소 미포함 참고 이미지)을 참고해 GPT 6.1 sol이 설계했습니다.
- **Purrwikimania 전투력 · 몹 스킬 자료(2026-12-29)** — https://www.purrwikimania.com/power
  권장 전투력에 따른 대미지 조정 표와 그 설명, 전투력 가중치 · 레벨 · 랭크별 기본 전투력, 추정 상수를 맞추는 데 쓴 상위권 공개 능력치(`/assets/fighters-holy-radiance.json`, 이름은 읽지도 옮기지도 않음)를 `tools/build_power.mjs` 로 `js/power.js` 에 옮겼습니다.
  일반 몹 스킬 · 비전의 계수 · 쿨다운 · 크기(`/assets/odyssey/data.json`, `/assets/mirage/data.json`, `/assets/duel.json`)는 `tools/build_mobkits.mjs` 로 `js/mobkits.js` 에, 환상계단 층별 권장 전투력은 `js/gamedata.js` 에 옮겼습니다. 모두 수치만 옮겼습니다.
- **Purrwikimania 결투 시뮬레이터** — https://www.purrwikimania.com/combat/duel
  배틀 화면 구성(행동 타임라인 · 한 행동씩 보기 · 전투 로그 · 전장 효과 표시 · 다시 볼 전투 고르기 · 시작 위치 지정)과 전장 모습(모래색 체크 타일 보드 → 「결투장 (게임풍)」 바닥)을 참고했습니다. 화면과 그림은 이 프로젝트에서 새로 만들었고, 그 사이트의 그림 · 코드는 쓰지 않았습니다.
  같은 사이트 자료(`/assets/duel.json`)에서 다음 수치를 옮겼습니다: 거리 유지 AI 대상 스킬(RangeType Far · DontKeepDistance), 소환 스킬의 소환수 정의(계승 비율 · 랭크 계수 · 고정치 커브 · 수명 · 위치 · 잠행 · 소환수 스킬의 타격 구역 · 계수 · 쿨다운 · 토템 오라), 거울 분신 정의, 작열 바닥 · 열상이 일으키는 스킬의 계수. 서브 랭크 기준값(능력치 화면의 수치 → % 환산)도 같은 사이트 자료입니다. 소환수 능력치 계산 순서 · 잠행 대상 규칙 · 수명 계산은 그 시뮬레이터의 설명문을 참고해 새로 작성했습니다.
- **Keripo — "[Sword x Staff] Damage Formula (Datamined)"** — https://keripo.com/2026/10/sword-x-staff-damage-formula-datamined/
  (원 정리: Reddit r/SwordxStaff_Official, 디컴파일 u/ninjan74) 피해 구간(Z1~Z6) 구조와 판정 순서 교차 확인.

수치는 패치로 달라질 수 있으며, 오류가 있다면 이 도구의 변환 · 모델링 과정에서 생긴 것입니다.

- **소드X스태프허브 (metahub.wiki)** — https://metahub.wiki/swordxstaff/ko/
  한국판 직업 · 스킬 · 비법 명칭을 같은 스킬 ID 기준으로 대조하는 데 사용했습니다.

- **소드×스태프 한섭 위키 (레딘)** — https://sxswiki-ledin-kr.netlify.app/
  콘텐츠 이름(환상계단 · 이그드라실 · 기신산 · 신수 시련), 신수 이름, 판타몬 7종의 한국 서버 명칭을 대조했습니다.

## 그림

- **카툰 렌더링 3D 모델(`assets/toon/`)** — OpenAI GPT 6.1 sol(Codex CLI)이 `tools/gen_toon.mjs` 의 지시문과 SD 시트 참고 이미지로 설계한 프리미티브 부품 목록이며,
  이 프로젝트의 `js/toon.js` 가 툰 셰이딩 · 외곽선 · 얼굴 · 관절 애니메이션을 더해 그립니다.
- **SD 직업 그림(`assets/sheets/`)** — 이 계산기 이용자가 제공한 「2D 게임 에셋 개발 시트」 6종(전사 · 마법사 · 기사 · 투사 · 주술사 · 현자)에서
  마스터 모델 · 방향 시트 · 동작 프레임 · 표정 · 이펙트를 `tools/extract_sheets.py` 로 잘라 배경을 지운 것입니다. 원본 시트는 저장소에 포함하지 않습니다.

- **GPT 6.1 sol 생성 SVG** — `assets/gpt/` 의 영웅 18종(직업별)과 몹 42종은 `tools/gen_art.mjs` 의 지시문으로 OpenAI GPT 6.1 sol(Codex CLI)이 새로 그린 그림입니다.
  게임의 공식 일러스트를 따라 그린 것이 아니며, 계산기에서 레이어(back/body/head/weapon) 분리 · 재채색 · 스티커 테두리 · 애니메이션을 더해 사용합니다.
- **전투 스킬 · 비법 아이콘(`assets/skills/`)과 한국어 스킬 이름 · 설명**은 게임사 저작물로 권리는 각 권리자에게 있습니다.
  [소드X스태프허브 스킬 도감](https://metahub.wiki/swordxstaff/ko/database/)에 공개된 한국판 리소스를 스킬 ID 기준으로 가져와, 비영리 팬 계산기에서 식별용으로만 씁니다.
  권리자의 요청이 있으면 즉시 내리겠습니다.
- **몹 스킬 · 비전 아이콘(`assets/mobskills/`)** 역시 게임 저작물이며, Purrwikimania 적 정보 페이지에 공개된 파일을 같은 목적·조건으로 씁니다.
- **game-icons.net** — https://game-icons.net — CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/)
  Lorc, Delapouite, Skoll, Carl Olsen 외 기여자의 실루엣 아이콘을 [Iconify](https://iconify.design) `game-icons` 묶음에서 가져와
  재채색 · 외곽선 · 스티커 테두리 · 합성 · 애니메이션을 더해 **몹 스탠디**와 **영웅의 무기 · 장식 부품**으로 재구성했습니다(`js/icons.js`, `js/sprites.js`).
  사용한 아이콘 이름은 `tools/build_icons.mjs` 에 있습니다.
- **2D 경기장 · 스킬 이펙트(`js/bg2d.js`, `js/fx2d.js`)** — 이 프로젝트에서 코드로 새로 그린 것입니다. 게임의 그림이나 이펙트 파일은 쓰지 않았고, 스킬 설명 · 원소 · 범위와 공개 플레이 영상의 화면 구성 · 움직임만 참고했습니다.
- **2D 캐릭터 · 몹 그림(`assets/poses/`, 202종)** — 팬 그림입니다. 공개된 화면과 아이콘에서 보이는 생김새를 글로 적고(`tools/art2d_list.mjs`), 그 글만으로 OpenAI GPT의 이미지 도구(Codex CLI, `tools/gen_poses.mjs`)가 새로 그렸습니다.
  게임의 그림 파일을 넣거나 베끼거나 참고 이미지로 주지 않았습니다. 얼굴 아이콘만 공개된 몹의 몸과 그림이 공개되지 않은 몹은 상상해서 그린 것이라 게임과 다를 수 있습니다.
  캐릭터 · 몬스터의 원래 디자인에 대한 권리는 게임의 각 권리자에게 있으며, 비영리 팬 계산기에서만 씁니다. 권리자의 요청이 있으면 즉시 내리겠습니다.
- 영웅 캐릭터(기사 · 투사 · 주술사 · 현자 계열)의 몸 · 얼굴 · 의상 리그와 3D 디오라마(섬, 나무, 폭포, 터미널 모놀리스)는 이 프로젝트에서 새로 그린 것입니다.
- **몹 · 보스 3D 모델(`assets/models/mob_*.glb`, `boss_*.glb`, 49종)** — 이 프로젝트를 위해 새로 쓴 설명으로 Higgsfield의 z_image가 그린 콘셉트 그림을 Tripo(이미지 → 3D)로 바꾼 모델을 Blender에서 다듬었습니다(정면 맞춤 · 감면 · 텍스처 축소 · Draco 압축). 게임 몬스터 그림은 참고하지 않았습니다.
- **콜로세움 전장(`assets/models/env_colosseum.glb`)** — `tools/blender_arena.py`로 Blender에서 새로 지은 모델입니다.
- **영웅 3D 모델(`assets/models/*.glb`, 6종)** — 사용자가 제공한 SD 에셋 시트 6종의 4방향 그림(원본 시트는 저장소 미포함)으로 Higgsfield의 Meshy 다중 이미지 → 3D(텍스처 · 리깅)가 생성한 모델입니다. 텍스처를 1024px로 줄이고 쓰지 않는 애니메이션 · 접선 자료를 뺐습니다. 게임 그림 · 모델은 쓰지 않았습니다.

## 라이브러리 · 글꼴

- **tesseract.js** 7 · **tesseract.js-core** 6(Tesseract OCR 엔진의 WebAssembly 빌드) · 한국어/영어 인식 데이터(kor · eng, tessdata best 정수판) — Apache-2.0 — `vendor/tesseract/LICENSE.txt`
- **three.js** r160 — MIT — `vendor/THREE-LICENSE.txt` (GLTFLoader · DRACOLoader · BufferGeometryUtils · SkeletonUtils 포함)
- **Draco 디코더** (`vendor/draco/`, three.js r160 배포본) — Google, Apache License 2.0 — https://github.com/google/draco
- **Blender** 5.4 — 모델 가공 · 전장 제작 도구로만 사용(결과물에 포함된 Blender 코드 없음)
- **Pretendard** — SIL Open Font License 1.1 (CDN 로드)
- **JetBrains Mono** — SIL Open Font License 1.1 (Google Fonts 로드)

터미널 화면은 Claude Code CLI의 분위기를 본뜬 장식이며 Anthropic의 공식 제품 화면이 아닙니다.
