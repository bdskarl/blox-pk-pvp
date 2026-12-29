# ⚽ BLOX PK — 3D 로블록스 스타일 승부차기 심리전 PvP

순수 **왼쪽 / 가운데 / 오른쪽** 가위바위보 심리전 + **10초 카운트다운** + **상대 패턴 노출 HUD** + **공수 교대 3D 카메라 전환** + **골대 뒤 LED 광고판 수익화**가 결합된 웹 3D 승부차기 게임입니다.

## 주요 기능
1. **3D 로블록스 스타일 스타디움 (Three.js)**: 외부 대용량 모델 없이 0.2MB대 번들로 1초 이내 즉시 실행.
2. **10초 심리전 & 상대 패턴 분석**: 상대의 좌/중/우 선호 비율과 최근 5구 히스토리를 현재 내 시점 기준으로 표시하고, 실시간 도발 말풍선으로 기싸움.
3. **실시간 PvP & 3.5초 스마트 AI 폴백**:
   - 대기열에 실유저가 있으면 즉시 `⚡ LIVE PvP`
   - 3.5초 내 미매칭 시 서버 패턴 AI(`🤖 PATTERN AI`)로 자동 매칭해 대기시간 제로
   - `?room=XXXXX` 링크로 1초 만에 친구와 실시간 1:1 대전
4. **글로벌/일간 랭킹 & 1위 무료 전광판**: 랭킹 1위의 닉네임·연승·한마디가 전 세계 경기장 중앙 LED 전광판에 실시간 표시.
5. **골대 뒤 LED 광고판 셀프-서브 수익화**:
   - 광고주/크리에이터가 직접 위치·기간(1일/7일/30일)·배너 문구/컬러/이미지를 입력해 예약 신청
   - 관리자 승인(`X-Admin-Key`) 즉시 WebSocket으로 전 세계 3D 경기장 LED 보드에 실시간 반영
   - 슬롯별 누적 노출수(Impressions)·클릭수(Clicks)·CTR(%) 영속 집계

## 로컬 실행
```bash
# 1) 프로덕션 단일 포트 실행 (권장 — PC + 같은 Wi-Fi 모바일 모두 접속 가능)
npm run build
npm start
# → http://127.0.0.1:3001  (또는 같은 Wi-Fi 폰에서 http://<내PC_IP>:3001)

# 2) 개발 모드 (터미널 2개)
npm run server   # 포트 3001 (WebSocket + REST API)
npm run dev      # 포트 5173 (Vite HMR + /api, /ws 프록시)
```

## 환경 변수
- `PORT`: 서버 포트 (기본 `3001`)
- `HOST`: 바인딩 호스트 (기본 `0.0.0.0`)
- `ADMIN_KEY`: 광고판 승인 어드민 키 (기본 `bloxpk-admin`, **운영 배포 시 반드시 변경**)

## 원클릭 클라우드 배포 (Render / Railway / Fly.io)
- **Render**: 이 저장소를 GitHub에 올리고 Render에서 *Blueprint*(`render.yaml`)로 연결하면 단일 Web Service(HTTP + WebSocket)로 즉시 무료 배포됩니다.
- **Docker (Fly.io / Railway / VPS)**: 포함된 `Dockerfile`로 바로 빌드·실행 가능합니다.
- **결제 연동 포인트**: `server/adStore.mjs`의 `submitAdRequest()` (`paymentStatus: 'demo_reserved'`) 위치에 토스페이먼츠 또는 Stripe Checkout 웹훅을 연결하면 결제 완료 건만 자동 대기열에 올라갑니다.
