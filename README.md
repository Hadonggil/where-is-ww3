# WHERE IS WW3? — Global Escalation Tracker

로그인·DB 없이 정적 호스팅(Vercel / GitHub Pages)과 주기적 JSON 갱신(`data/tension.json`, `data/baseline.json`)으로 동작하는 글로벌 긴장도·확전 임계 지수 대시보드입니다.

## 폴더 구조

```text
where-is-ww3/
├── index.html                        # 4개 탭 기반 에디토리얼 대시보드 마크업
├── styles.css                        # 라이트 / 다크 테마 지원 스타일시트
├── app.js                            # 데이터 로드, URL 시나리오 공유, PNG 카드 저장, 시뮬레이터
├── api/
│   └── og.js                         # (선택) Vercel Edge 동적 OG 미리보기 이미지 엔드포인트
├── data/
│   ├── tension.json                  # 프론트엔드가 읽는 최신 지수·전선·시그널 데이터
│   └── baseline.json                 # 30일 이동 기준선 정규화용 일별 원시 지표
├── collector/                        # 다중 채널 수집·클러스터링·정규화 모듈 (표준 라이브러리)
│   ├── collect.py                    # CLI 진입점 (--mock / --dry-run 지원)
│   ├── sources.py                    # 외신 RSS, GDELT, YouTube RSS, Google Trends, Telegram OSINT, 시장지표, Reddit(선택)
│   ├── scoring.py                    # 노이즈 필터, 사건 클러스터링, 30일 Z-Score 정규화, 동조화 필터
│   ├── test_collector.py             # 단위 테스트
│   └── requirements.txt              # Python 표준 라이브러리 전용
├── .github/
│   ├── ISSUE_TEMPLATE/scenario_proposal.yml
│   └── workflows/update-data.yml     # 3시간 주기 자동 수집 및 커밋 워크플로우
├── package.json                      # Vercel Edge OG(@vercel/og) 의존성
└── vercel.json                       # data/tension.json 캐시 제어 설정
```

## 로컬 실행

```bash
python3 -m http.server 4173
```

브라우저에서 `http://localhost:4173`을 열어 확인합니다.

## 수집기 실행 및 테스트

```bash
# 단위 테스트
python3 -m unittest discover -s collector -p "test_*.py" -v

# 오프라인 목업 시뮬레이션 (파일 미변경)
python3 collector/collect.py --mock --dry-run

# 실제 다중 채널 수집 결과를 data/tension.json & data/baseline.json에 반영
python3 collector/collect.py
```

### 선택 환경변수 (GitHub Secrets)
* `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`: 설정 시 `r/worldnews`, `r/geopolitics` OAuth 수집을 추가로 활성화합니다. (미설정 시 안전하게 건너뜁니다.)
