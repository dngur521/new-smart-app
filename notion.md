# 개요

라즈베리파이 5에서 운영 중인 개인 스마트홈 대시보드.

아두이노로 에어컨 IR 제어, DHT22로 온습도 수집,

Wemos D1 + PMS7003으로 미세먼지 수집,

CCTV 스트리밍, AI 챗봇을 웹에서 통합 관리한다.

---

# 시스템 구성

| 구성 요소 | 역할 |
| --- | --- |
| 라즈베리파이 5 | 서버 호스팅 (백엔드 + 프론트 빌드 서빙), Nginx 리버스 프록시, CCTV·ttyd 프록시, DHT22 센서 데이터 수집 |
| 아두이노 Uno (USB) | 에어컨 IR 신호 발신 + TENT6000 빛센서 — `/dev/arduino` (udev 심볼릭 링크 고정, `/etc/udev/rules.d/99-arduino.rules`, VID:2341/PID:0043) |
| 아두이노 클론 CH340 (USB) | PTZ 서보모터 제어 (`Servo.ino`) — `/dev/ttyUSB0` (udev 룰 없음) |
| Logitech C270 (USB) | CCTV 웹캠 (`/dev/cctv`, udev 고정, `/etc/udev/rules.d/99-webcam.rules`, VID:046d/PID:0825, MJPG 최대 1280x960 30fps) |
| Galaxy S20 (WiFi) | 플래시라이트 제어 — Termux + Termux:API 기반 HTTP 서버 (`torch-server.py`, 포트 8282), 고정 IP `192.168.0.13` |
| Wemos D1 (ESP8266) + PMS7003 | WiFi 미세먼지 센서 모듈, 독립 HTTP 서버로 동작 — 고정 IP `192.168.0.38` (`Sensor.ino` 내 `WiFi.config()`로 설정) |
| MariaDB | 온습도 기록, 미세먼지 기록, 에어컨 제어 기록, 예약 기록, 사용자 저장 |
| Redis | Refresh Token 저장 (7일 TTL, 사용 시마다 로테이션) |

---

# 서비스 구성 (pm2)

| 이름 | 역할 | 포트 |
| --- | --- | --- |
| `backend` | Flask API 서버 (`app.py`) | 5000 |
| `chatbot` | AI 챗봇 서버 (`chatbot.py`, Google Gemini 2.5 Flash) | 5001 |
| `cctv` | mjpg_streamer (Logitech C270, MJPG 1280x960 30fps) | 8080 |
| `audio-rtc` | WebRTC 오디오 스트림 (`audio_webrtc.py`, C270 마이크, ALSA `plughw:2,0`, ffmpeg → PCM 48kHz → Opus 인코딩, ~50ms 딜레이) | 8083 |
| `ttyd` | 웹 콘솔 (`--writable --base-path /console-ws`) | 7681 |

---

# 기술 스택

**백엔드**

- Python 3, Flask (`app.py`: API 서버, `chatbot.py`: AI 챗봇 서버)
- MariaDB, Redis
- adafruit-circuitpython-dht — DHT22 GPIO 직접 읽기 (`use_pulseio=False`)
- requests — Wemos D1 HTTP 폴링 (5분 정각마다 미세먼지 수집)
- pyserial — 아두이노 시리얼 통신
- bcrypt / PyJWT — 비밀번호 해싱 및 JWT 인증
- APScheduler — 에어컨 예약 실행 (매분 cron 트리거)
- google-genai (Gemini 2.5 Flash) — 자연어 에어컨 제어·조회 AI 챗봇
- aiortc / aiohttp / av — WebRTC 오디오 스트리밍 (`audio_webrtc.py`, C270 마이크)
- systemd + pm2로 운영

**프론트엔드**

- React + Vite
- MUI (Material UI), @mui/x-charts, @mui/x-date-pickers
- TanStack Query (React Query)
- Axios (`withCredentials: true`로 쿠키 자동 전송)
- dayjs
- OpenWeatherMap API (외부 날씨)

**아두이노**

- `Arduino/IR/` (Uno 정품, `/dev/arduino`): IRremote 라이브러리, LG IR 프로토콜 (`irsend.sendLG`), TENT6000 빛센서 (A0)
- `Arduino/Servo/Servo.ino` (CH340 클론, `/dev/ttyUSB0`): 연속 회전형 서보 2축, 시리얼 명령 `MOVE left/right/up/down`
- `Arduino/Sensor/Sensor.ino` (Wemos D1, ESP8266): PMS7003 미세먼지, WiFi HTTP 서버 `/dust`

---

# 기능 목록

| 기능 | 설명 |
| --- | --- |
| 홈 대시보드 | 실시간 시계 + 외부 날씨, 실내 환경 요약, 에어컨 빠른 제어, 오늘 온습도·미세먼지 추이 차트 |
| 에어컨 제어 | 냉방/제습, 온도(18~30도), 바람 세기(약/중/강/자동) IR 제어 |
| 단축 명령 | 전원 ON/OFF, 파워냉방 원클릭 |
| 에어컨 예약 | 켜기(모드·온도·풍량)·끄기 예약, 1분 단위 시각 설정, APScheduler 1분 간격 실행, 예약 목록·취소·일괄 삭제 |
| 에어컨 실시간 상태 | TENT6000 빛센서 기반 켜짐/꺼짐 감지, 에어컨 제어·예약 페이지·홈 대시보드에 초록/빨간 상태 배지, ~5초 자동 폴링 |
| AI 챗봇 | 우하단 FAB, Google Gemini 2.5 Flash 기반 자연어 에어컨 제어·온도 조회, Python-first fast path (LLM 미호출 최소화), 대화 히스토리 10턴 유지 |
| 실시간 온습도·미세먼지 | DHT22(온습도), PMS7003(PM1.0·PM2.5·PM10) 5초마다 자동 갱신 |
| 온습도·미세먼지 기록 | 5분 정각마다 DB 저장, dht-history 조회 후 타임스탬프 범위로 dust-history 순차 조회 후 5분 버킷으로 병합 표시, 날짜/시간으로 특정 기록으로 바로 이동 |
| 에어컨 제어 기록 | 전송 명령어 및 아두이노 응답 이력, 날짜/시간으로 특정 기록으로 바로 이동 |
| CCTV | Nginx로 프록시한 MJPEG 실시간 스트리밍, 해상도 드롭다운으로 실시간 변경 (mjpg_streamer 재시작 + 스트림 자동 재연결), PTZ 서보 D-패드 제어 (상/하/좌/우, 꾹 누르면 200ms 간격 연속 이동) |
| C270 오디오 스트리밍 | CCTV 페이지 토글 버튼으로 WebRTC 오디오 수신 — RTCPeerConnection으로 offer 생성 → ICE gathering 완료 후 `/rtc-offer` POST → aiortc answer → UDP 직접 연결, 브라우저 `<audio>` srcObject로 재생 |
| S20 플래시라이트 | CCTV 페이지 토글 버튼으로 Galaxy S20 플래시 켜기/끄기, Termux:API `termux-torch` 명령 HTTP 래핑, Flask `POST /api/torch` → S20 `192.168.0.13:8282` 프록시 |
| 시스템 모니터링 | CPU/RAM/Storage(NVMe)/Network 실시간 현황 (3초마다 갱신) |
| 예약 재부팅 | 시스템 모니터링 페이지 내 섹션 — 매일 지정 시각(`hour:minute`)에 라즈베리파이 자동 재부팅, APScheduler cron, `reboot_schedule.json`에 영속 저장 (서버 재시작 시 복원) |
| 시스템 콘솔 | ttyd 기반 웹 터미널 |
| 회원 관리 | 로그인, 회원가입, 비밀번호 변경, 회원 탈퇴 |
| 다크모드 | 라이트/다크/시스템 설정 3가지 모드, localStorage에 저장 |

---

# 시스템 아키텍처 흐름도

```mermaid
graph TB
    subgraph Client["브라우저 (React SPA)"]
        UI["에어컨 제어·예약 / 온습도·미세먼지 / CCTV / AI 챗봇 / 시스템 모니터링 / 콘솔"]
        OWM["OpenWeatherMap API"]
    end

    subgraph Pi5["Raspberry Pi 5 (Nginx + Flask 백엔드)"]
        NX_STATIC["/ → 정적 파일 dist/"]
        NX_API["/api/* → Flask (5000)"]
        NX_CHAT["/api/chat → chatbot.py (5001)"]
        NX_CCTV["/cctv-stream/ → MJPEG"]
        NX_CON["/console/ → ttyd"]
        AUTH["인증 — JWT HttpOnly Cookie / Redis Refresh Token"]
        AIR["에어컨 API — /arduino/send-command / /arduino/aircon-history"]
        STATUS["에어컨 상태 API — /arduino/aircon-status (TENT6000 빛센서)"]
        SCHEDULE["예약 API — /schedule/aircon (APScheduler 1분 간격)"]
        TEMP["온습도 API — /arduino/dht-sensor / /arduino/dht-history"]
        DUST["미세먼지 API — /arduino/dust-sensor / /arduino/dust-history"]
        CCTV_CFG["CCTV API — /system/cctv/config"]
        PTZ["PTZ API — /servo/move (서보 방향 제어)"]
        TORCH["플래시 API — /torch (S20:8282 프록시)"]
        RTC["WebRTC 시그널링 — /rtc-offer (aiortc)"]
        CHATBOT["AI 챗봇 — chatbot.py / Google Gemini 2.5 Flash"]
        DB[("MariaDB")]
        DHT["DHT22 (GPIO 26)"]
    end

    subgraph ArduinoIR["Arduino Uno (/dev/arduino)"]
        IR["IR 송신 — LG IR Protocol"]
        LIGHT["TENT6000 빛센서 (에어컨 표시등)"]
    end

    subgraph ArduinoServo["Arduino CH340 (/dev/ttyUSB0)"]
        SERVO["서보모터 Pan/Tilt — 연속 회전형"]
    end

    subgraph Wemos["Wemos D1 (ESP8266)"]
        PMS["PMS7003 미세먼지 센서 — HTTP /dust"]
    end

    subgraph S20["Galaxy S20 (WiFi, 192.168.0.13)"]
        TORCH_SRV["torch-server.py (Termux:API, 포트 8282)"]
    end

    AC["에어컨"]
    CAM["웹캠 MJPEG (Logitech C270)"]
    TTYD["ttyd 웹 터미널"]

    UI -- "HTTPS + Cookie" --> Pi5
    UI -- "HTTPS" --> OWM
    NX_STATIC --> UI
    NX_API --> AUTH
    NX_API --> AIR
    NX_API --> STATUS
    NX_API --> SCHEDULE
    NX_API --> TEMP
    NX_API --> DUST
    NX_API --> CCTV_CFG
    NX_API --> PTZ
    NX_API --> TORCH
    NX_API --> RTC
    NX_CHAT --> CHATBOT
    NX_CCTV --> CAM
    NX_CON --> TTYD

    AUTH --> DB
    AIR --> DB
    AIR -- "Serial: SEND N,5" --> IR
    STATUS -- "시리얼 조회" --> LIGHT
    SCHEDULE --> DB
    SCHEDULE -- "Serial: SEND N,5" --> IR
    TEMP --> DB
    DUST --> DB
    DHT -- "5분 주기 수집" --> DB
    DUST -- "5분 주기 HTTP 폴링" --> PMS

    PTZ -- "Serial: MOVE dir (/dev/ttyUSB0)" --> SERVO
    TORCH -- "HTTP POST" --> TORCH_SRV
    RTC -- "WebRTC UDP (Opus)" --> UI
    IR -- "IR 신호" --> AC
```

---

# 아두이노 시리얼 포트 설정

## IR Arduino (Uno 정품)

udev 룰로 `/dev/arduino` 심볼릭 링크를 고정해 USB 재연결·업로드 후 포트 번호가 바뀌는 문제를 해결.

```
# /etc/udev/rules.d/99-arduino.rules
SUBSYSTEM=="tty", ATTRS{idVendor}=="2341", ATTRS{idProduct}=="0043", SYMLINK+="arduino"
```

적용: `sudo udevadm control --reload-rules && sudo udevadm trigger`

`app.py`의 `SERIAL_PORT`는 `/dev/arduino`로 고정.

## Servo Arduino (CH340 클론)

CH340 클론은 udev 룰 없이 `/dev/ttyUSB0`으로 연결된다. USB 포트 변경 시 번호가 달라질 수 있음.

`app.py`의 `SERVO_PORT`는 `/dev/ttyUSB0`으로 고정.

> **업로드 시 주의**: 두 Arduino 모두 업로드 전 `pm2 stop backend` 필수 (포트 점유 충돌).

---

# 아두이노 명령어 코드 체계

## IR Arduino — 에어컨 제어

라즈베리파이 → 아두이노 시리얼 통신 프로토콜: `SEND <index>,<repeats>`

| 인덱스 범위 | 내용 |
| --- | --- |
| 0 | 전원 OFF |
| 1 | 전원 ON + 냉방 기본값 |
| 2 | 파워냉방 |
| 3 ~ 54 | 냉방 (바람 4단계 × 온도 13단계) |
| 55 ~ 106 | 제습 (바람 4단계 × 온도 13단계) |

- `repeats=5` 고정 — LG IR 수신 안정성 확보 목적
- 프론트 `commandUtils.js`의 `commandDescriptions[]`와 인덱스 1:1 매핑

예약 실행 시 인덱스 계산: `기저값 + (temperature - 18)`

| DB mode | DB wind | 기저값 |
| --- | --- | --- |
| cool | low | 3 |
| cool | mid | 16 |
| cool | high | 29 |
| cool | auto | 42 |
| dry | low | 55 |
| dry | mid | 68 |
| dry | high | 81 |
| dry | auto | 94 |

## Servo Arduino — PTZ 서보 제어

라즈베리파이 → 서보 아두이노 시리얼 통신 프로토콜: `MOVE <direction>`

| 명령 | 동작 |
| --- | --- |
| `MOVE left` | Pan 좌회전 (핀 9) |
| `MOVE right` | Pan 우회전 (핀 9) |
| `MOVE up` | Tilt 위 (핀 10) |
| `MOVE down` | Tilt 아래 (핀 10) |

- 연속 회전형 서보 — 1회 명령 = 20ms 구동 후 중립(90°) 복귀 (`step()`)
- up/down은 하드웨어 배선 반전으로 백엔드에서 방향 swap (`up` 수신 → `down` 전송, 반대도 동일)
- 응답 없음 (write only)
- 프론트에서 버튼 꾹 누르는 동안 200ms 간격으로 연속 전송

---

# 인증 흐름

```
로그인 요청
→ 백엔드: access_token(30분) + refresh_token(7일, Redis 저장)을 HttpOnly 쿠키로 발급
→ 브라우저: 이후 모든 요청에 쿠키 자동 첨부 (withCredentials: true)
→ access_token 만료(401) 시: 인터셉터가 /auth/refresh 자동 호출 + 토큰 로테이션
  - 동시에 여러 요청이 401을 받으면 첫 번째만 refresh 실행, 나머지는 대기 후 재시도 (경쟁 조건 방지)
→ refresh_token도 만료 시: 로그아웃 처리 후 로그인 페이지로 이동
```

신규 가입 계정은 `is_active = FALSE`로 생성되며, 관리자가 DB에서 직접 활성화해야 로그인 가능.

---

# 작업 기록

- [프론트 + 백엔드] 에어컨 예약 — 동일 시간 중복 등록 방지
    - **문제**: 같은 시간에 예약을 두 번 등록해도 아무 오류 없이 둘 다 저장됨
    - **원인**: POST /api/schedule/aircon에 중복 체크 로직이 없었고, chatbot.py도 DB에 직접 INSERT하는 구조라 REST API 검증을 우회함
    - **해결**:
        - app.py INSERT 전 동일 scheduled_at + status='pending' 행 존재 여부 조회 추가
        - chatbot.py tool_create_aircon_schedule()에도 동일 중복 체크 추가
        - 중복 시 HTTP 409 + "이미 예약된 시간입니다." 반환
        - 프론트 AirconSchedulePage.jsx onError에서 e.response?.data?.message로 백엔드 메시지 직접 표시

- [프론트 + 백엔드] 에어컨 예약 — 과거 시간 등록 방지
    - **문제**: 이미 지난 시간으로 예약 등록 시 즉시 에어컨이 작동됨 (다음 1분 체크에서 바로 실행)
    - **원인**: scheduled_at 유효성 검증에 과거 시각 체크가 없었음
    - **해결**:
        - app.py에 scheduled_at <= datetime.now() 조건 추가
        - chatbot.py에도 동일 조건 추가
        - 위반 시 HTTP 400 + "예약 시간은 현재 시각 이후여야 합니다." 반환
        - 프론트 onError에서 동일하게 백엔드 메시지 표시 (409 처리와 통합)

- [백엔드] 에어컨 스케줄 실행 시 history 이중 기록
    - **문제**: 에어컨 예약 실행 시 이력 테이블에 같은 명령이 2건씩 기록됨
    - **원인**: send_command_to_arduino()가 이미 history에 INSERT하는데, _execute_aircon_schedule()에서 _record_history()를 별도로 또 호출
    - **해결**:
        - _execute_aircon_schedule()에서 _record_history() 중복 호출 제거
        - 미사용 _record_history() 함수 삭제 후 DB 헬퍼 리팩토링 시 재추가

- [백엔드] torch 엔드포인트 — JSON 없이 요청 시 500 오류
    - **문제**: POST /api/torch에 Content-Type 없이 요청하면 500 Internal Server Error 발생
    - **원인**: request.json이 None일 때 .get() 호출 → AttributeError
    - **해결**:
        - request.get_json(silent=True) or {} 로 교체 (다른 엔드포인트와 동일하게 통일)

- [백엔드] 미사용 인증 없는 엔드포인트 제거
    - **문제**: POST /api/sensor/dust가 인증 없이 외부에서 미세먼지 데이터를 임의로 DB에 삽입 가능한 상태
    - **원인**: ESP8266이 직접 POST하던 구조의 잔재 — 현재는 라즈베리파이가 폴링하는 방식으로 변경됐음에도 엔드포인트가 남아있었음
    - **해결**:
        - 엔드포인트 삭제

- [백엔드] DB 헬퍼 함수 추출 및 전체 코드 리팩토링
    - **문제**: 모든 엔드포인트에 conn/cursor 생성 → execute → close 보일러플레이트가 반복되어 코드 가독성 저하
    - **원인**: DB 접근 패턴을 추상화하는 공통 헬퍼가 없었음
    - **해결**:
        - _db_fetchone, _db_fetchall, _db_insert, _db_execute, _record_history 5개 헬퍼 추가
        - 전체 엔드포인트 및 백그라운드 태스크를 헬퍼 기반으로 교체 (약 330줄 감소)
        - API 동작 및 응답 형식 변경 없음 — 프론트 수정 불필요

---

# 향후 검토 사항

- **HTTPS 배포 시:** 쿠키에 `Secure` 속성 추가 권장
