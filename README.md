# WHERE IS WW3? — Global Escalation Tracker

로그인·DB 없이 정적 호스팅(Vercel / GitHub Pages)과 주기적 JSON 갱신(`data/tension.json`)으로 동작하는 글로벌 긴장도·확전 임계 지수 대시보드입니다.

## 폴더 구조

```text
where-is-ww3/
├── index.html                        # 상황실/브리핑 보드 마크업
├── styles.css                        # 무광 다크/헤어라인 스타일시트
├── app.js                            # 데이터 로드, 게이지·트렌드 렌더, What-If 시뮬레이터
├── data/
│   └── tension.json                  # 프론트엔드가 읽는 단일 데이터 계약
├── collector/                        # 1순위 무료 소스 수집·노이즈 필터·지수 산출
│   ├── collect.py                    # CLI 진입점 (--mock / --dry-run 지원)
│   ├── sources.py                    # RSS(BBC/Al Jazeera/NPR/UN), GDELT, Yahoo Finance(WTI/Gold/VIX)
│   ├── scoring.py                    # 노이즈 필터, 전선 분류, 0~100 지수 산출
│   ├── test_collector.py             # 단위 테스트
│   └── requirements.txt              # Python 표준 라이브러리 전용 (외부 의존성 없음)
├── .github/workflows/update-data.yml # 3시간 주기 자동 수집 및 커밋 워크플로우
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

# 실제 1순위 소스 수집 (드라이런)
python3 collector/collect.py --dry-run

# 실제 수집 결과를 data/tension.json에 반영
python3 collector/collect.py
```
