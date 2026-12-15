/**
 * WHERE IS WW3? — Defense & Strategic Think-Tank Reports Preact Island (Phase 3 Step 3)
 * Declarative Preact components for Sync Status, Summary Strip, Filter Bars,
 * Report Cards Grid, and Split-Pane Defense Dossier Reader.
 */
import { render } from "preact";

export interface ReportMarketLink {
  sym: string;
  ko: string;
  en: string;
}

export interface RawReport {
  id?: string | number;
  org?: string;
  org_name?: string;
  org_name_ko?: string;
  title?: string;
  summary?: string;
  theater?: string;
  topic?: string;
  url?: string;
  published_at?: string;
  _isPortal?: boolean;
}

export interface NormalizedReport extends RawReport {
  summary: string;
  _isPortal: boolean;
  _rid: string;
  _normTh: string;
  _pubMs: number;
  _host: string;
  _mkt: ReportMarketLink | null;
  _hay: string;
}

export interface ReportsSyncStatusProps {
  isKo: boolean;
  syncState: string;
  totalCount: number;
  lastSyncRel: string;
  onRetry: () => void;
}

export interface ReportsSummaryStripProps {
  isKo: boolean;
  totalCount: number;
  activeOrgCount: number;
  recent7dCount: number;
  nucMissileCount: number;
  cyberSeaCount: number;
  isAllActive: boolean;
  isRecent7dActive: boolean;
  activeTopicFilter: string;
  onResetAll: () => void;
  onToggleRecent7d: () => void;
  onToggleTopicGroup: (topicGroup: string) => void;
}

export interface ReportsFilterOption {
  code: string;
  label: string;
  badgeText?: string;
  isPortalOnly?: boolean;
  title?: string;
}

export interface ReportsFilterBarProps {
  options: ReportsFilterOption[];
  activeCode: string;
  dataAttrName: "data-report-org" | "data-report-theater" | "data-report-topic";
  onSelect: (code: string) => void;
}

export interface ReportsGridProps {
  isKo: boolean;
  isLoadingSkeleton: boolean;
  reports: NormalizedReport[];
  selectedReportId: string;
  readIds: Set<string>;
  bookmarkedIds: Set<string>;
  savedOnly: boolean;
  hasActiveFilter: boolean;
  thLabels: Record<string, string>;
  theaterToZone: Record<string, string>;
  formatRelativeTime: (iso: string) => string;
  formatTimestamp: (iso: string) => string;
  inferSignalMarket: (sig: { title?: string; summary?: string; theater?: string }) => ReportMarketLink | null;
  onSelectReport: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onOpenLink: (id: string) => void;
  onResetFilters: () => void;
}

export interface ReportReaderProps {
  isKo: boolean;
  report: NormalizedReport | null;
  isBookmarked: boolean;
  isRead: boolean;
  thLabels: Record<string, string>;
  theaterToZone: Record<string, string>;
  formatRelativeTime: (iso: string) => string;
  formatTimestamp: (iso: string) => string;
  inferSignalMarket: (sig: { title?: string; summary?: string; theater?: string }) => ReportMarketLink | null;
  onToggleBookmark: (id: string) => void;
  onToggleRead: (id: string) => void;
  onOpenLink: (id: string) => void;
  onCopyBrief: (btn: HTMLElement | null, text: string) => void;
}

function TacIcon({ name }: { name: string }) {
  return (
    <svg class="tac-ico" aria-hidden="true">
      <use href={`#ico-${name}`} />
    </svg>
  );
}

export function ReportsSyncStatus({
  isKo,
  syncState,
  totalCount,
  lastSyncRel,
  onRetry,
}: ReportsSyncStatusProps) {
  if (syncState === "loading") {
    return (
      <>
        <span class="reports-sync-dot" aria-hidden="true" />
        <span>
          {isKo
            ? "7개 국방·안보 싱크탱크 최신 피드 동기화 중..."
            : "Syncing live feeds from 7 defense think tanks..."}
        </span>
      </>
    );
  }
  if (syncState === "live") {
    return (
      <>
        <span class="reports-sync-dot" aria-hidden="true" />
        <span>
          {isKo
            ? `라이브 피드 동기화 완료 (${totalCount}건${lastSyncRel ? ` · ${lastSyncRel}` : ""})`
            : `Live feeds synced (${totalCount} reports${lastSyncRel ? ` · ${lastSyncRel}` : ""})`}
        </span>
      </>
    );
  }
  if (syncState === "fallback" || syncState === "error") {
    const msg =
      syncState === "fallback"
        ? isKo
          ? "실시간 리포트 API 일시 미응답 · 로컬 스냅샷 데이터를 표시 중입니다."
          : "Live reports API unreachable · Showing cached snapshot."
        : isKo
          ? "실시간 피드 연결 실패 · 공식 싱크탱크 포털 링크를 표시합니다."
          : "Live feed connection failed · Showing official think-tank portals.";
    return (
      <>
        <span class="reports-sync-dot" aria-hidden="true" />
        <span>{msg}</span>
        <button type="button" class="btn-chip" data-reports-retry="1" onClick={onRetry}>
          {isKo ? "다시 시도" : "Retry"}
        </button>
      </>
    );
  }
  return null;
}

export function ReportsSummaryStrip({
  isKo,
  totalCount,
  activeOrgCount,
  recent7dCount,
  nucMissileCount,
  cyberSeaCount,
  isAllActive,
  isRecent7dActive,
  activeTopicFilter,
  onResetAll,
  onToggleRecent7d,
  onToggleTopicGroup,
}: ReportsSummaryStripProps) {
  return (
    <>
      <button
        type="button"
        class={`sig-sum-btn ${isAllActive ? "is-active" : ""}`.trim()}
        data-rep-sum="all"
        onClick={onResetAll}
      >
        <span>{isKo ? "수집 리포트" : "REPORTS"}</span>
        <strong>{totalCount}</strong>
      </button>
      <span
        class="sig-sum-btn is-confirmed"
        style={{ cursor: "default" }}
        title={
          isKo
            ? "라이브 피드 수신 기관 / 전체 7개 싱크탱크"
            : "Active live feeds / 7 tracked think tanks"
        }
      >
        <span>{isKo ? "라이브 기관" : "LIVE ORGS"}</span>
        <strong>{activeOrgCount} / 7</strong>
      </span>
      <button
        type="button"
        class={`sig-sum-btn ${isRecent7dActive ? "is-active" : ""}`.trim()}
        data-rep-sum="recent7d"
        onClick={onToggleRecent7d}
      >
        <span>{isKo ? "최근 7일" : "LAST 7D"}</span>
        <strong>{recent7dCount}</strong>
      </button>
      <button
        type="button"
        class={`sig-sum-btn is-high ${activeTopicFilter === "nuclear,missile" ? "is-active" : ""}`.trim()}
        data-rep-sum="nuclear,missile"
        onClick={() => onToggleTopicGroup("nuclear,missile")}
      >
        <span>{isKo ? "핵·미사일" : "NUCLEAR / MISSILE"}</span>
        <strong>{nucMissileCount}</strong>
      </button>
      <button
        type="button"
        class={`sig-sum-btn is-corroborated ${activeTopicFilter === "cyber,maritime" ? "is-active" : ""}`.trim()}
        data-rep-sum="cyber,maritime"
        onClick={() => onToggleTopicGroup("cyber,maritime")}
      >
        <span>{isKo ? "해상·사이버" : "MARITIME / CYBER"}</span>
        <strong>{cyberSeaCount}</strong>
      </button>
    </>
  );
}

export function ReportsFilterBar({
  options,
  activeCode,
  dataAttrName,
  onSelect,
}: ReportsFilterBarProps) {
  return (
    <>
      {options.map((opt) => {
        const dataProps = { [dataAttrName]: opt.code };
        return (
          <button
            key={opt.code}
            type="button"
            class={`filter-btn ${activeCode === opt.code ? "is-active" : ""} ${opt.isPortalOnly ? "is-portal-org" : ""}`.trim()}
            title={opt.title || undefined}
            onClick={() => onSelect(opt.code)}
            {...dataProps}
          >
            {opt.label}
            {opt.badgeText !== undefined ? (
              <span class="report-org-count">{opt.badgeText}</span>
            ) : null}
          </button>
        );
      })}
    </>
  );
}

export function ReportsGrid({
  isKo,
  isLoadingSkeleton,
  reports,
  selectedReportId,
  readIds,
  bookmarkedIds,
  savedOnly,
  hasActiveFilter,
  thLabels,
  theaterToZone,
  formatRelativeTime,
  formatTimestamp,
  inferSignalMarket,
  onSelectReport,
  onToggleBookmark,
  onOpenLink,
  onResetFilters,
}: ReportsGridProps) {
  if (isLoadingSkeleton) {
    return (
      <>
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} class="report-skeleton-card" aria-hidden="true">
            <div class="skel-line is-sm" />
            <div class="skel-line is-lg" />
            <div class="skel-line is-md" />
          </div>
        ))}
      </>
    );
  }

  if (!reports.length) {
    return (
      <div class="reports-empty-state">
        <p class="row-desc">
          {savedOnly
            ? isKo
              ? "저장된 북마크 리포트가 없습니다. 카드의 ☆ 버튼을 눌러 저장해 보세요."
              : "No bookmarked reports yet. Click ☆ on any report to save it."
            : isKo
              ? "선택한 조건에 해당하는 리포트가 없습니다."
              : "No reports match the active filters."}
        </p>
        {hasActiveFilter ? (
          <button
            type="button"
            class="btn-chip is-accent"
            data-reports-empty-reset="1"
            onClick={onResetFilters}
          >
            {isKo ? "필터 초기화" : "Reset Filters"}
          </button>
        ) : null}
      </div>
    );
  }

  const mapBtnLabel = isKo ? "지도" : "Map";
  const citeBtnLabel = isKo ? "토론" : "Discuss";

  return (
    <>
      {reports.map((r) => {
        const rid = r._rid || String(r.id || "");
        const orgLabel = isKo && r.org_name_ko ? r.org_name_ko : r.org_name || r.org || "";
        const thCode = r.theater || "GLOBAL";
        const normTh = r._normTh || thCode;
        const thLabel = thLabels[thCode] || thCode;
        const mapZone = theaterToZone[thCode] || "global";
        const topic = r.topic || "strategy";
        const host = r._host || "";
        const repMkt =
          r._mkt ||
          inferSignalMarket({ title: r.title, summary: r.summary, theater: normTh }) || {
            sym: "BZ=F",
            ko: "브렌트유",
            en: "Brent",
          };
        const dateRel = r.published_at
          ? formatRelativeTime(r.published_at)
          : isKo
            ? "공식 포털"
            : "Official Portal";
        const dateTitle = r.published_at ? formatTimestamp(r.published_at) : "";
        const cta = r._isPortal
          ? isKo
            ? "공식 아카이브 ↗"
            : "Official Portal ↗"
          : isKo
            ? "원문 ↗"
            : "Report ↗";
        const isSel = rid === selectedReportId;
        const isRead = readIds.has(rid);
        const isBm = bookmarkedIds.has(rid);

        return (
          <article
            key={rid}
            class={`report-card is-topic-${topic} ${r._isPortal ? "is-portal-fallback" : ""} ${isSel ? "is-selected" : ""} ${isRead ? "is-read" : ""}`.trim()}
            data-report-id={rid}
            onClick={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest("a, button")) return;
              onSelectReport(rid);
            }}
          >
            <div class="report-card-top">
              <div class="report-badges">
                {!isRead ? (
                  <span
                    class="report-unread-dot"
                    title={isKo ? "미열람" : "Unread"}
                    aria-hidden="true"
                  />
                ) : null}
                <span class="report-org-badge">{orgLabel}</span>
                <span class="report-theater-pill">{thLabel}</span>
              </div>
              <div class="report-top-right">
                <span class="report-date" title={dateTitle}>
                  {dateRel}
                </span>
                <button
                  type="button"
                  class={`report-bm-btn ${isBm ? "is-saved" : ""}`.trim()}
                  data-rep-bm={rid}
                  aria-label={
                    isBm
                      ? isKo
                        ? "북마크 해제"
                        : "Remove bookmark"
                      : isKo
                        ? "북마크 저장"
                        : "Bookmark report"
                  }
                  aria-pressed={isBm}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(rid);
                  }}
                >
                  {isBm ? "★" : "☆"}
                </button>
              </div>
            </div>

            {r._isPortal ? (
              <div class="mono-tag">
                {isKo
                  ? "실시간 RSS 일시 미수신 · 공식 리포트 포털 직접 연결"
                  : "Live RSS unavailable · Direct link to official archive"}
              </div>
            ) : null}

            <h3 class="report-title">{r.title || ""}</h3>
            {r.summary ? <p class="report-summary">{r.summary}</p> : null}

            <div class="report-footer">
              <span class="report-topic-tag">
                #{topic}
                {host ? (
                  <>
                    {" "}
                    <span class="report-host-tag">· {host}</span>
                  </>
                ) : null}
              </span>
              <div class="report-footer-actions">
                <button class="discuss-sig-btn" type="button" data-rep-signals-th={normTh}>
                  {isKo ? "징후" : "Intel"}
                </button>
                <button
                  class="discuss-sig-btn is-market-link"
                  type="button"
                  data-sig-market={repMkt.sym}
                >
                  {isKo ? `시장 · ${repMkt.ko}` : `Mkt · ${repMkt.en}`}
                </button>
                <button
                  class="discuss-sig-btn is-ai-link"
                  type="button"
                  data-sig-ai-kind="report"
                  data-sig-ai-title={r.title || ""}
                  data-sig-ai-theater={thLabel}
                  data-sig-ai-source={orgLabel}
                >
                  AI
                </button>
                <button
                  class="discuss-sig-btn"
                  type="button"
                  data-sig-map-zone={mapZone}
                  data-rep-id={rid}
                >
                  <TacIcon name="globe" /> {mapBtnLabel}
                </button>
                <button
                  class="discuss-sig-btn"
                  type="button"
                  data-cite-title={r.title || ""}
                  data-cite-url={r.url || ""}
                  data-cite-source={r.org_name || r.org || ""}
                  data-cite-theater={normTh}
                >
                  {citeBtnLabel}
                </button>
                <a
                  class="btn-lowest-price"
                  href={r.url || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-rep-open-link={rid}
                  onClick={() => onOpenLink(rid)}
                >
                  {cta}
                </a>
              </div>
            </div>
          </article>
        );
      })}
    </>
  );
}

export function ReportReader({
  isKo,
  report,
  isBookmarked,
  isRead,
  thLabels,
  theaterToZone,
  formatRelativeTime,
  formatTimestamp,
  inferSignalMarket,
  onToggleBookmark,
  onToggleRead,
  onOpenLink,
  onCopyBrief,
}: ReportReaderProps) {
  if (!report) {
    return (
      <div class="inspector-empty">
        {isKo
          ? "좌측 목록에서 국방 리포트를 선택하면 상세 브리핑과 교차 분석 도구가 표시됩니다."
          : "Select a defense report from the list to inspect the full brief and cross-system tools."}
      </div>
    );
  }

  const rid = report._rid || String(report.id || "");
  const orgLabel =
    isKo && report.org_name_ko ? report.org_name_ko : report.org_name || report.org || "";
  const thCode = report.theater || "GLOBAL";
  const normTh = report._normTh || thCode;
  const thLabel = thLabels[thCode] || thCode;
  const mapZone = theaterToZone[thCode] || "global";
  const topic = report.topic || "strategy";
  const host = report._host || "";
  const repMkt =
    report._mkt ||
    inferSignalMarket({ title: report.title, summary: report.summary, theater: normTh }) || {
      sym: "BZ=F",
      ko: "브렌트유",
      en: "Brent",
    };
  const dateFull = report.published_at
    ? formatTimestamp(report.published_at)
    : isKo
      ? "상설 아카이브 포털"
      : "Official Archive Portal";
  const dateRel = report.published_at ? formatRelativeTime(report.published_at) : "";
  const cta = report._isPortal
    ? isKo
      ? "공식 아카이브 열기 ↗"
      : "Open Official Portal ↗"
    : isKo
      ? "원문 리포트 열기 ↗"
      : "Open Primary Report ↗";

  return (
    <>
      <div class="insp-head">
        <div class="insp-kicker-row">
          <span class="insp-kicker">{isKo ? "국방 브리핑 도시에" : "DEFENSE DOSSIER"}</span>
          <span class="report-org-badge">{orgLabel}</span>
          <span class="report-theater-pill">{thLabel}</span>
        </div>
        <h3 class="insp-title">{report.title || ""}</h3>
        <div class="insp-meta-line">
          #{topic}
          {host ? ` · ${host}` : ""} · {dateFull}
          {dateRel ? ` (${dateRel})` : ""}
        </div>
      </div>

      <p class={`insp-summary${report.summary ? "" : " is-no-excerpt"}`}>
        {report.summary ||
          (isKo
            ? "원문 피드에서 본문 요약을 제공하지 않는 리포트입니다. 아래 'AI 3줄 브리핑'으로 핵심 요지를 즉시 확인하거나 원문을 열어보세요."
            : "This feed does not include an excerpt. Use 'AI 3-Line Brief' below for an instant summary or open the primary report.")}
      </p>

      <div class="report-reader-status-row">
        <button
          type="button"
          class={`btn-chip ${isBookmarked ? "is-accent" : ""}`.trim()}
          data-rep-bm={rid}
          onClick={() => onToggleBookmark(rid)}
        >
          {isBookmarked ? (isKo ? "★ 저장됨" : "★ Saved") : isKo ? "☆ 북마크" : "☆ Save"}
        </button>
        <button
          type="button"
          class="btn-chip"
          data-rep-toggle-read={rid}
          onClick={() => onToggleRead(rid)}
        >
          {isRead ? (isKo ? "✓ 읽음" : "✓ Read") : isKo ? "○ 미열람" : "○ Mark Read"}
        </button>
        <button
          type="button"
          class="btn-chip"
          data-rep-copy="1"
          onClick={(e) => {
            const txt = `[${orgLabel} · ${thLabel}] ${report.title || ""}\n${report.url || ""}`;
            onCopyBrief(e.currentTarget as HTMLElement, txt);
          }}
        >
          {isKo ? "인용 복사" : "Copy Brief"}
        </button>
      </div>

      <div class="insp-actions">
        <a
          class="btn-chip is-accent"
          href={report.url || "#"}
          target="_blank"
          rel="noopener noreferrer"
          data-rep-open-link={rid}
          onClick={() => onOpenLink(rid)}
        >
          {cta}
        </a>
        <button class="discuss-sig-btn" type="button" data-rep-signals-th={normTh}>
          <TacIcon name="radio" /> {isKo ? "전선 징후" : "Front Intel"}
        </button>
        <button
          class="discuss-sig-btn is-market-link"
          type="button"
          data-sig-market={repMkt.sym}
        >
          {isKo ? `시장 · ${repMkt.ko}` : `Mkt · ${repMkt.en}`}
        </button>
        <button
          class="discuss-sig-btn is-ai-link"
          type="button"
          data-sig-ai-kind="report"
          data-sig-ai-title={report.title || ""}
          data-sig-ai-theater={thLabel}
          data-sig-ai-source={orgLabel}
        >
          {isKo ? "AI 3줄 브리핑" : "AI 3-Line Brief"}
        </button>
        <button
          class="discuss-sig-btn"
          type="button"
          data-sig-map-zone={mapZone}
          data-rep-id={rid}
        >
          <TacIcon name="globe" /> {isKo ? "지도" : "Map"}
        </button>
        <button
          class="discuss-sig-btn"
          type="button"
          data-cite-title={report.title || ""}
          data-cite-url={report.url || ""}
          data-cite-source={report.org_name || report.org || ""}
          data-cite-theater={normTh}
        >
          {isKo ? "워룸 토론" : "Discuss"}
        </button>
      </div>
    </>
  );
}

export function mountReportsSyncStatus(host: HTMLElement, props: ReportsSyncStatusProps): void {
  render(<ReportsSyncStatus {...props} />, host);
}

export function mountReportsSummaryStrip(host: HTMLElement, props: ReportsSummaryStripProps): void {
  render(<ReportsSummaryStrip {...props} />, host);
}

export function mountReportsFilterBar(host: HTMLElement, props: ReportsFilterBarProps): void {
  render(<ReportsFilterBar {...props} />, host);
}

export function mountReportsGrid(host: HTMLElement, props: ReportsGridProps): void {
  render(<ReportsGrid {...props} />, host);
}

export function mountReportReader(host: HTMLElement, props: ReportReaderProps): void {
  render(<ReportReader {...props} />, host);
}
