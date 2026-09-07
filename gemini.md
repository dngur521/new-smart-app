# GEMINI.md — Smart Home Dashboard 프로젝트 가이드 및 개발 지침

이 문서는 라즈베리파이 5 기반 스마트홈 대시보드 프로젝트의 구조, 아키텍처, 프론트엔드/백엔드/하드웨어 연동 규격, 코딩 컨벤션 및 개발 규칙을 집대성한 가이드입니다. 기존 Claude 지침(`CLAUDE.md`)을 완벽히 계승하고 심화하여 작업의 일관성을 보장합니다.

---

## 1. 프로젝트 개요

- **목적**: 라즈베리파이 5 기반의 홈 자동화 및 모니터링 웹 대시보드
- **주요 기능**:
  - 에어컨 IR 제어 (냉방/제습, 풍량, 희망온도 18~30℃, 단축 명령)
  - TENT6000 빛센서 기반 에어컨 실시간 켜짐/꺼짐 상태 감지 (~5초 폴링)
  - 에어컨 시각 예약 (APScheduler 기반 1분 단위, 켜기/끄기, 과거/중복 검증)
  - DHT22 온습도 실시간 모니터링 (5초 폴링) 및 5분 주기 기록
  - Wemos D1 + PMS7003 WiFi 미세먼지(PM1.0/2.5/10) 실시간 모니터링 및 기록
  - 온습도 + 미세먼지 기록 5분 버킷 병합 조회 및 타임스탬프 바로가기
  - Logitech C270 CCTV 실시간 MJPEG 스트리밍 (해상도 실시간 변경)
  - C270 마이크 WebRTC(aiortc) 기반 저지연 오디오 스트리밍 (~50ms)
  - 아두이노 기반 PTZ 서보모터 2축 D-Pad 제어 (꾹 누를 시 200ms 연속 이동)
  - Galaxy S20 플래시라이트 제어 (Termux:API HTTP 프록시)
  - Google Gemini 2.5 Flash 기반 자연어 스마트홈 제어 AI 챗봇 (Python fast-path 내장)
  - Pi 5 시스템 자원 모니터링 (CPU, RAM, NVMe 온도/용량/IO, 네트워크) 및 매일 예약 재부팅
  - ttyd 기반 웹 시스템 콘솔 (`/console-ws/`)
  - 라이트 / 다크 / 시스템 설정 3모드 반응형 테마

---

## 2. 시스템 아키텍처

```
[ 브라우저 (React 18 SPA) ]
   │
   ├─ HTTPS (withCredentials: true) ──► Nginx (리버스 프록시)
   │                                     ├─ /               ─► 정적 빌드 서빙 (dist/)
   │                                     ├─ /api/*          ─► Flask 백엔드 (포트 5000)
   │                                     ├─ /api/chat       ─► chatbot.py (포트 5001, Gemini 2.5 Flash)
   │                                     ├─ /cctv-stream/   ─► mjpg_streamer (포트 8080)
   │                                     ├─ /rtc-offer      ─► audio_webrtc.py (포트 8083, aiortc)
   │                                     └─ /console-ws/    ─► ttyd (포트 7681)
   └─ HTTPS ──────────────────────────► OpenWeatherMap API (외부 날씨)

[ Flask 백엔드 (라즈베리파이 5) ]
   ├─ MariaDB (인증, 온습도/미세먼지 이력, 에어컨 제어/예약 기록)
   ├─ Redis (Refresh Token 7일 TTL 로테이션 관리)
   ├─ DHT22 센서 (GPIO 26 직접 읽기)
   ├─ 시리얼 통신 (/dev/arduino) ──► Arduino Uno (IR LED 발신 + TENT6000 에어컨 빛센서)
   ├─ 시리얼 통신 (/dev/ttyUSB0) ─► Arduino CH340 (PTZ 2축 서보모터)
   ├─ HTTP GET (192.168.0.38)    ──► Wemos D1 + PMS7003 (미세먼지 HTTP 서버)
   └─ HTTP POST (192.168.0.13:8282)► Galaxy S20 Termux (플래시라이트)
```

---

## 3. 기술 스택

### 프론트엔드 (본 저장소)
- **프레임워크**: React 18.2, Vite 5.2 (SPA)
- **UI 컴포넌트**: Material UI (MUI v5), Emotion (`@emotion/react`, `@emotion/styled`)
- **차트 및 피커**: `@mui/x-charts` (LineChart), `@mui/x-date-pickers` (DateTimePicker)
- **상태 관리 & 데이터 페칭**: `@tanstack/react-query` v5 (React Query)
- **HTTP 클라이언트**: `axios` (쿠키 자동 동기화 `withCredentials: true`)
- **라우팅**: `react-router-dom` v6
- **날짜/시간**: `dayjs` (한국어 로케일)
- **웹 터미널 / 유틸**: `xterm`, `xterm-addon-fit`, `@fontsource/pretendard`

### 백엔드 & 인프라 (라즈베리파이 5)
- **언어 및 프레임워크**: Python 3, Flask (`app.py`, `chatbot.py`, `audio_webrtc.py`)
- **프로세스 관리**: `pm2`
- **데이터베이스**: MariaDB, Redis (토큰 관리)
- **센서/하드웨어 제어**: `pyserial`, `adafruit-circuitpython-dht`, `APScheduler`, `aiortc`, `aiohttp`, `av`
- **AI 챗봇**: `google-genai` (Gemini 2.5 Flash)

---

## 4. 디렉터리 구조 및 파일 역할

```
src/
├── App.jsx                    # 라우팅 테이블 정의 (ProtectedRoute 적용)
├── main.jsx                   # QueryClient, ThemeProvider, AuthProvider 진입점
├── index.css                  # 글로벌 스타일 (Pretendard 폰트 등)
├── theme.js                   # MUI 커스텀 테마 생성 함수 (Light/Dark 팔레트, 컴포넌트 오버라이드)
├── components/
│   ├── AirconStatusBadge.jsx  # 에어컨 TENT6000 빛센서 기반 켜짐/꺼짐 원형 상태 배지
│   ├── ChatBot.jsx            # 우하단 고정 FAB 및 대화형 AI 어시스턴트 모달 패널
│   ├── Layout.jsx             # 상단 AppBar, 반응형 사이드바 Drawer, 테마 전환 메뉴
│   └── ProtectedRoute.jsx     # 비인증 접근 차단 및 로그인 페이지 리다이렉트
├── context/
│   ├── AuthContext.jsx        # JWT 인증 상태 관리, 401 Axios 인터셉터 토큰 갱신 큐
│   └── ThemeContext.jsx       # 라이트/다크/시스템 모드 상태 및 matchMedia 감지
├── hooks/
│   ├── useApi.js              # TanStack Query 기반 모든 API 훅 집약 (조회/뮤테이션)
│   └── useAuth.js             # AuthContext 단축 접근 훅
├── pages/
│   ├── AirControlPage.jsx     # 에어컨 IR 제어 및 최근 설정값 자동 복원
│   ├── AirconSchedulePage.jsx # 에어컨 켜기/끄기 예약 생성, 테이블 관리, 일괄 삭제
│   ├── AirHistoryPage.jsx     # 에어컨 제어 기록 테이블 (타임스탬프 검색 탐색)
│   ├── CctvPage.jsx           # CCTV MJPEG 스트림, 해상도 변경, PTZ 서보, WebRTC 오디오, S20 플래시
│   ├── HomePage.jsx           # 홈 대시보드 (실시간 시계, 외부 날씨, 센서 요약, 추이 차트, 빠른 제어)
│   ├── LoginPage.jsx          # 사용자 로그인
│   ├── RegisterPage.jsx       # 신규 회원가입 (가입 후 관리자 DB 활성화 필요)
│   ├── NotFoundPage.jsx       # 404 페이지
│   ├── ProfilePage.jsx        # 내 정보 조회, 비밀번호 변경, 회원 탈퇴
│   ├── SystemConsolePage.jsx  # ttyd 기반 라즈베리파이 5 웹 터미널 iframe
│   ├── SystemInfoPage.jsx     # CPU/RAM/NVMe/네트워크 실시간 현황 및 예약 재부팅 설정
│   ├── TempCheckPage.jsx      # 실시간 온습도 및 미세먼지 게이지/카드
│   └── TempHistoryPage.jsx    # 온습도·미세먼지 기록 테이블 및 일간 추이 차트
└── utils/
    ├── colorUtils.js          # 온도/습도/미세먼지(PM1.0, PM2.5, PM10) 농도별 동적 색상
    └── commandUtils.js        # 에어컨 인덱스(0~106) <-> 설정(모드/온도/풍량) 변환 유틸
```

---

## 5. 핵심 연동 규격 및 프로토콜

### 1) 인증 (Authentication) & 토큰 갱신 (Refresh Queue)
- **방식**: JWT를 **HttpOnly 쿠키**에 저장 (`access_token`: 30분, `refresh_token`: 7일)
- 프론트엔드는 JS 상에 토큰 문자열을 직접 보관하지 않음 (`withCredentials: true`로 자동 전송)
- **Axios 401 인터셉터 큐잉**:
  - `access_token` 만료로 동시에 여러 API가 401을 반환할 때, 첫 번째 요청만 `/api/auth/refresh`를 호출하고 나머지는 `pendingRequests` 배열에 Promise로 대기
  - 갱신 완료 후 대기 중인 모든 요청을 원래 파라미터로 재시도 (Redis refresh token rotation 충돌 방지)
  - refresh 실패 시 전체 대기 요청 reject 후 `logout()` 실행

### 2) 에어컨 제어 프로토콜 (`SEND <index>,5`)
- 라즈베리파이 → 아두이노 Uno: 시리얼 명령 `SEND <index>,5` (LG IR 프로토콜, 5회 반복 송신)
- **인덱스 규격 (`commandUtils.js`)**:
  - `0`: 전원 OFF
  - `1`: 전원 ON + 냉방 기본값 (18℃, 약풍)
  - `2`: 파워냉방
  - `3 ~ 54`: 냉방 (풍량 4단계 × 온도 13단계 [18~30℃])
  - `55 ~ 106`: 제습 (풍량 4단계 × 온도 13단계 [18~30℃])
  - 인덱스 계산 공식: `기저값 + (온도 - 18)`
    - 냉방: 약풍(3), 중풍(16), 강풍(29), 자동(42)
    - 제습: 약풍(55), 중풍(68), 강풍(81), 자동(94)

### 3) 에어컨 실시간 상태 감지
- 에어컨 표시등 전면에 장착된 TENT6000 빛센서 (`/api/arduino/aircon-status`)
- 프론트 `useAirconStatus`: 0.5초 간격으로 5회 샘플링하여 1회라도 `light_value >= threshold`이면 `is_on: true` 판단 (2.5초 간격 폴링)

### 4) 에어컨 예약 시스템
- APScheduler 1분 주기 cron 실행
- 켜기 예약 실행 시: `SEND 1,5` (전원 ON) 송신 후 2초 대기 후 설정 온도 IR 송신
- 백엔드 예외 처리: 과거 시각 예약 시 `400 Bad Request`, 동일 분 중복 예약 시 `409 Conflict` 반환
- 프론트는 백엔드의 `message`를 추출하여 Snackbar 경고로 직접 표시

### 5) CCTV & 하드웨어 제어
- **MJPEG 스트림**: `/cctv-stream/` (Nginx 프록시), 해상도 변경 시 `/api/system/cctv/config` POST 호출 후 스트림 이미지 재연결
- **PTZ 서보 D-Pad**: 아두이노 CH340 (`/dev/ttyUSB0`), 시리얼 명령 `MOVE left/right/up/down`
  - 꾹 누르고 있는 동안 `setInterval` 200ms 주기로 반복 송신
  - 백엔드에서 하드웨어 배선 반전 대응을 위해 `up`과 `down` 스왑 처리됨
- **WebRTC 오디오**: Logitech C270 마이크 (`audio_webrtc.py`)
  - 브라우저 `RTCPeerConnection` 생성 → 오디오 수신 전용 offer 생성 → ICE gathering 완료 대기 → `POST /rtc-offer` (aiortc) → SDP answer 수신 후 UDP 연결
  - `e.streams[0] ?? new MediaStream([e.track])`로 streamless 트랙 호환 처리
- **S20 플래시라이트**: `POST /api/torch` → Galaxy S20 Termux 서버(`192.168.0.13:8282`)로 프록시

### 6) 센서 데이터 수집 및 히스토리 버킷 병합
- DHT22 (GPIO 26): 5초 실시간 폴링, 5분 정각마다 DB 적재
- Wemos D1 PMS7003 (WiFi `192.168.0.38`): 5초 실시간 폴링, 5분 정각마다 DB 적재
- **히스토리 병합 (`useTempHistory`)**:
  - `GET /arduino/dht-history`로 온습도 행을 가져온 뒤, 시작/종료 시점 범위(`from`, `to`)로 `GET /arduino/dust-history` 순차 호출
  - 타임스탬프를 5분 단위 버킷(`getBucket`)으로 라운딩하여 클라이언트 측에서 Map으로 1:1 매핑 결합

---

## 6. 개발 규칙 및 컨벤션 (필수 준수)

### 1) 응답 및 대화 스타일
- **언어**: 한국어로 소통
- **길이**: 응답은 군더더기 없이 짧고 명확하게 작성
- **이모지**: **대화 응답 본문에서는 이모지를 일절 사용하지 않음** (커밋 메시지에만 사용)

### 2) 커밋 메시지 규칙
반드시 이모지를 접두사로 붙인 **한국어 한 줄 메시지**로 작성합니다.

```
✨ feat: 새 기능
🐛 fix: 버그 수정
🎨 style: UI/스타일 변경
♻️ refactor: 리팩토링
📝 docs: 문서
🔧 chore: 설정/환경
```

### 3) 코드 작성 규칙
- **컴포넌트 분리**:
  - 라우트 페이지: `src/pages/`
  - 공통 UI 컴포넌트: `src/components/`
- **API 연동**:
  - 모든 API 요청 및 캐싱은 `src/hooks/useApi.js` 내에서 TanStack Query (`useQuery`, `useMutation`)로 작성
  - **인증이 필요한 모든 API 훅은 반드시 `enabled: isAuthenticated` 옵션 포함**
  - 캐시 무효화가 필요한 경우 `useQueryClient`의 `invalidateQueries` 사용
- **유틸리티**: `src/utils/`에 분리 (`commandUtils.js`, `colorUtils.js` 등)
- **주석**: 직관적으로 알 수 있는 코드에는 주석을 달지 않고, 이유나 하드웨어 특수성이 명확하지 않은 로직에만 최소한으로 작성
- **안전성**: 하드웨어 포트나 외부 센서 통신 실패 시 UI 렌더링이 깨지지 않도록 옵셔널 체이닝(`?.`) 및 에러 폴백 처리 철저히 적용

### 4) 노션 정리 요청 시 포맷
사용자가 작업 내역에 대해 노션 정리를 요청할 경우 반드시 다음 템플릿을 준수합니다.

```markdown
- [영역] 작업 제목
    - **문제**: 어떤 문제가 있었는지
    - **원인**: 왜 그 문제가 발생했는지
    - **해결**:
        - 해결 방법 상세 항목 1
        - 해결 방법 상세 항목 2
```

- **영역 태그**: `[프론트]` / `[백엔드]` / `[프론트 + 백엔드]` / `[아두이노]`

---

## 7. 환경 변수 가이드 (`.env`)

| 환경 변수 | 설명 | 기본값 / 예시 |
|---|---|---|
| `VITE_API_TARGET` | 백엔드 서버 주소 (Vite 개발 프록시 대상) | `http://localhost:5000` |
| `VITE_CCTV_STREAM_URL` | Nginx MJPEG 스트리밍 프록시 경로 | `/cctv-stream/` |
| `VITE_RTC_OFFER_URL` | WebRTC 시그널링 엔드포인트 경로 | `/rtc-offer` |
| `VITE_WEATHER_API_KEY` | OpenWeatherMap API 인증 키 | (개인 API 키) |
| `VITE_WEATHER_CITY` | 날씨 조회 대상 도시명 | `Seoul` |

---

## 8. 하드웨어 포트 & 시스템 관리 주의사항

1. **아두이노 포트 고정 (udev)**:
   - IR Uno 아두이노는 `/etc/udev/rules.d/99-arduino.rules`를 통해 `/dev/arduino`로 심볼릭 링크 고정
   - CH340 서보 아두이노는 `/dev/ttyUSB0` 사용
   - **주의**: 아두이노 스케치 업로드 시에는 반드시 `pm2 stop backend`를 실행하여 포트 점유를 해제해야 함
2. **pm2 프로세스 구성**:
   - `backend` (Flask 5000)
   - `chatbot` (chatbot.py 5001)
   - `cctv` (mjpg_streamer 8080)
   - `audio-rtc` (audio_webrtc.py 8083)
   - `ttyd` (ttyd 7681)
3. **신규 계정 활성화**:
   - 회원가입된 사용자는 DB에서 `is_active = FALSE`로 생성되므로, 관리자가 MariaDB에서 수동 활성화해야 로그인 가능
