import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";
import { ApiError, fetchFeed, refreshFeed } from "./api";
import type { CommitSeries, FeedResponse, Project, RefreshResponse, Schedule, Snapshot } from "./types";
import {
  capabilitySourceLabel,
  downloadCsv,
  formatCompact,
  formatDate,
  formatDateTime,
  formatNumber,
  formatShortDateTime,
  formatTime,
  formatWan,
  runStatusLabel,
  triggerLabel,
} from "./format";

const TOC_ITEMS = [
  { id: "summary", num: "01", label: "摘要与洞察", labelEn: "Summary & Insights", page: "p.01" },
  { id: "top5", num: "02", label: "今日 Top 5", labelEn: "Today's Top 5", page: "p.02" },
  { id: "themes", num: "03", label: "主题分布", labelEn: "Topic Mix", page: "p.05" },
  { id: "activity", num: "04", label: "活跃趋势", labelEn: "Activity Trend", page: "p.07" },
  { id: "methodology", num: "05", label: "研究方法", labelEn: "Methodology", page: "p.09" },
  { id: "history", num: "06", label: "更新记录", labelEn: "Update Log", page: "p.11" },
  { id: "sources", num: "07", label: "数据来源", labelEn: "Sources & Notes", page: "p.12" },
];

const SERIES_COLORS = ["#1a1d24", "#1f5a4a", "#b07a2a", "#5c7a99", "#8f4a3a"];

const CATEGORY_EN: Record<string, string> = {
  ai: "AI Tools & Agents",
  creative: "AI-Generated & Creative Web",
  game: "Games & Interactive",
  hardware: "Hardware & Gadgets",
  paper: "Papers & Research",
  books: "Books & Reading",
  curiosity: "Curiosities & Community",
  tool: "Handy Tools & Apps",
  other: "Other Open Source",
  coding: "Coding Agents",
  agent: "Agents & Automation",
  infra: "Model & Inference Infra",
  security: "AI Security",
  media: "Generative Media",
  data: "Knowledge & Data",
  app: "AI Apps & Productivity",
};

function Bi({ zh, en, block = false }: { zh: ReactNode; en: ReactNode; block?: boolean }) {
  if (block) {
    return (
      <span className="bi-block">
        <span className="bi-zh">{zh}</span>
        <span className="bi-en" lang="en">
          {en}
        </span>
      </span>
    );
  }
  return (
    <span className="bi-inline">
      <span className="bi-zh">{zh}</span>
      <span className="bi-sep" aria-hidden="true">
        {" "}
        /{" "}
      </span>
      <span className="bi-en" lang="en">
        {en}
      </span>
    </span>
  );
}

function BiBlock({ zh, en, className = "" }: { zh: ReactNode; en: ReactNode; className?: string }) {
  return (
    <div className={`bi-block ${className}`}>
      <p className="bi-zh">{zh}</p>
      <p className="bi-en" lang="en">
        {en}
      </p>
    </div>
  );
}

function categoryEnOf(project: Project): string {
  return project.categoryEn || CATEGORY_EN[project.categoryKey] || "AI Projects";
}

function insightEn(insight: Snapshot["insights"][number], snapshot: Snapshot): { title: string; body: string } {
  if (insight.titleEn && insight.bodyEn) return { title: insight.titleEn, body: insight.bodyEn };
  const { projects, stats } = snapshot;
  const top = projects[0];
  if (insight.kind === "leader" && top) {
    return {
      title: `${top.fullName} added ${formatNumber(top.weeklyGain)} stars this week`,
      body: `Ranked #1 by our composite heat score (${top.heatScore}) in ${categoryEnOf(top)}. It now has ${formatNumber(top.stars)} stars and ${formatNumber(top.forks)} forks.`,
    };
  }
  if (insight.kind === "riser") {
    const riser = [...projects].sort((a, b) => b.growthRate - a.growthRate)[0];
    const rate = Math.min(riser.growthRate, 999.9);
    return {
      title: `${riser.fullName} grew about ${rate}% week over week`,
      body: `Measured as weekly star gain ÷ starting stars, it is the fastest riser in the Top 5, adding ${formatNumber(riser.weeklyGain)} stars this week — about ${rate}% of its starting base.`,
    };
  }
  if (insight.kind === "fresh") {
    const fresh = projects[1] || top;
    const snippet = fresh.positioning.length > 110 ? `${fresh.positioning.slice(0, 107).trimEnd()}…` : fresh.positioning;
    return {
      title: `${fresh.fullName}: today's pick in ${categoryEnOf(fresh)}`,
      body: `${snippet} Averaging about ${fresh.starsPerDay} stars/day since creation.`,
    };
  }
  if (insight.kind === "mix") {
    const themes = [...new Set(projects.map((project) => project.category))];
    return {
      title: `Five picks across ${themes.length} themes`,
      body: `Selected for theme diversity from ${snapshot.poolSize} trending and curated candidates: ${themes.join(", ")}.`,
    };
  }
  const topCategoryCount = projects.filter((project) => project.category === stats.topCategory).length;
  const topCategoryProject = projects.find((project) => project.category === stats.topCategory);
  const topCategoryEn = stats.topCategoryEn || (topCategoryProject ? categoryEnOf(topCategoryProject) : "AI Projects");
  return {
    title: `${topCategoryEn} takes ${topCategoryCount} of the 5 spots`,
    body: `Across ${snapshot.poolSize} AI candidates, ${stats.topLanguage || "multiple languages"} is the most common primary language in the Top 5; see the trend chart below for commit activity.`,
  };
}

type Notice = { kind: "success" | "info" | "error"; text: string };

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg className={spinning ? "icon icon-spin" : "icon"} viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M16.2 7.4A6.7 6.7 0 1 0 16.5 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path d="M16.6 3.6v4.1h-4.1" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M5.5 7V3.5h9V7M5.5 14.5H4a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 4 7.5h12A1.5 1.5 0 0 1 17.5 9v4a1.5 1.5 0 0 1-1.5 1.5h-1.5M5.5 11.5h9v5h-9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3v9.2M6.2 8.6 10 12.4l3.8-3.8M4 15.8h12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowUpRight({ className = "icon icon-sm" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronDown() {
  return (
    <svg className="icon chevron" viewBox="0 0 16 16" aria-hidden="true">
      <path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SectionKicker({ num, children }: { num: string; children: ReactNode }) {
  return (
    <div className="section-kicker">
      <span className="mono kicker-num">{num}</span>
      <span className="kicker-line" aria-hidden="true" />
      <span className="kicker-label">{children}</span>
    </div>
  );
}

function useElementWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(Math.floor(element.getBoundingClientRect().width));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function TocList({
  active,
  onNavigate,
}: {
  active: string;
  onNavigate?: () => void;
}) {
  return (
    <ol className="toc-list">
      {TOC_ITEMS.map((item) => {
        const isActive = active === item.id;
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className={isActive ? "toc-link is-active" : "toc-link"}
              aria-current={isActive ? "location" : undefined}
              onClick={onNavigate}
            >
              <span className="mono toc-num">{item.num}</span>
              <span className="toc-label">
                <Bi zh={item.label} en={item.labelEn} block />
              </span>
              <span className="mono toc-page">{item.page}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

function Hero({
  snapshot,
  schedule,
  isStatic = false,
  autoUpdateEnabled = false,
}: {
  snapshot: Snapshot | null;
  schedule: Schedule | null;
  isStatic?: boolean;
  autoUpdateEnabled?: boolean;
}) {
  const dateLabel = snapshot ? formatDate(snapshot.fetchedAt) : "等待首次抓取";
  const poolLabel = snapshot ? `${snapshot.poolSize} CANDIDATES` : "NO SNAPSHOT YET";
  const updateLabelZh = autoUpdateEnabled
    ? `${schedule ? schedule.label : "每天 08:17（北京时间）"}由 GitHub Actions 自动更新`
    : isStatic
      ? "每日自动抓取待后端可用后启用"
      : `${schedule ? schedule.label : "每天 08:17（北京时间）"}自动抓取`;
  const updateLabelEn = autoUpdateEnabled
    ? "Auto-updated daily at 08:17 (Beijing) by GitHub Actions"
    : isStatic
      ? "Daily auto-update is not enabled yet"
      : "Auto-updated daily at 08:17 (Beijing)";
  return (
    <section className="hero" aria-labelledby="report-title">
      <div className="hero-top">
        <p className="eyebrow">
          DAILY BRIEFING <span aria-hidden="true">·</span> 每日简报 <span aria-hidden="true">·</span> {dateLabel}{" "}
          <span aria-hidden="true">·</span> {poolLabel}
        </p>
        <span className="source-badge">
          <span className="source-dot" aria-hidden="true" />
          {autoUpdateEnabled ? "公开数据 · 自动更新 / Auto-updated" : isStatic ? "公开数据 · 静态快照 / Static snapshot" : "公开数据 · 自动抓取 / Auto-fetched"}
        </span>
      </div>
      <h1 id="report-title">
        <span className="nowrap">GitHub 上值得看的</span> <span className="nowrap">5 个开源项目</span>{" "}
        <span className="hero-em nowrap">— 今天看什么。</span>
        <span className="hero-en" lang="en">
          Five open-source projects worth a look on GitHub — what to explore today.
        </span>
      </h1>
      <div className="hero-meta">
        <span>
          <strong>{isStatic && !autoUpdateEnabled ? "静态报告 / Static report" : "自动采集 / Auto-collected"}</strong> · 每日雷达 / Daily Radar
        </span>
        <span className="meta-sep" aria-hidden="true">·</span>
        <span>数据源 / Source: GitHub Trending 日榜 + 精选主题 / daily trending + curated themes</span>
        <span className="meta-sep" aria-hidden="true">·</span>
        <span>
          {snapshot ? `最近抓取 / Last fetched: ${formatDateTime(snapshot.fetchedAt)}（北京时间 / Beijing）` : "尚无更新记录 / No snapshot yet"}
        </span>
        <span className="meta-sep" aria-hidden="true">·</span>
        <span>
          {updateLabelZh} <span className="bi-en" lang="en">/ {updateLabelEn}</span>
        </span>
      </div>
    </section>
  );
}

function KpiStrip({ snapshot }: { snapshot: Snapshot }) {
  const { stats } = snapshot;
  return (
    <div className="kpi-strip" role="list" aria-label="本期关键指标">
      <div className="kpi-cell" role="listitem">
        <span className="kpi-label">
          <Bi zh="TOP 增星" en="Top star gain" block />
        </span>
        <strong className="kpi-value">{formatNumber(stats.topGain ?? stats.topWeeklyGain)}</strong>
        <span className="kpi-delta">
          <span aria-hidden="true">▲</span> {stats.topRepo || stats.topWeeklyGainRepo}
        </span>
      </div>
      <div className="kpi-cell" role="listitem">
        <span className="kpi-label">
          <Bi zh="TOP 5 合计增星" en="Top 5 combined star gain" block />
        </span>
        <strong className="kpi-value">{formatWan(stats.totalGain ?? stats.totalWeeklyGain)}</strong>
        <span className="kpi-delta">
          <span aria-hidden="true">▲</span> {snapshot.poolSize} 个候选 / candidates
        </span>
      </div>
      <div className="kpi-cell" role="listitem">
        <span className="kpi-label">
          <Bi zh="TOP 5 累计星标" en="Top 5 total stars" block />
        </span>
        <strong className="kpi-value">{formatWan(stats.totalStars)}</strong>
        <span className="kpi-delta kpi-delta-gold">
          <span aria-hidden="true">▲</span> {stats.topLanguage} 为主 / mostly {stats.topLanguage}
        </span>
      </div>
    </div>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const sourceNote = capabilitySourceLabel(project.capabilitiesSource);
  return (
    <article className="project-card" aria-labelledby={`project-${project.rank}`}>
      <div className="project-head">
        <div className="project-rank" aria-hidden="true">
          <span className="mono">{String(project.rank).padStart(2, "0")}</span>
        </div>
        <div className="project-title-wrap">
          <div className="project-tags">
            <span className={`tag tag-${project.categoryKey}`}>
              <Bi zh={project.category} en={categoryEnOf(project)} />
            </span>
            <span className="tag tag-ghost">{project.language || "未标注语言 / N/A"}</span>
            <span className="heat-pill">
              <Bi zh="热度" en="Heat" /> <strong>{project.heatScore}</strong>
            </span>
          </div>
          <h3 id={`project-${project.rank}`} className="project-name">
            <a href={project.url} target="_blank" rel="noopener noreferrer">
              <span className="project-owner">{project.owner} /</span> {project.name}
              <span className="sr-only">（在新窗口打开 GitHub 仓库）</span>
            </a>
          </h3>
        </div>
      </div>

      <div className="heat-meter" aria-hidden="true">
        <span style={{ width: `${Math.max(8, Math.min(100, project.heatScore))}%` }} />
      </div>

      <div className="project-field">
        <div className="field-label-row">
          <span className="field-label">
            <Bi zh="定位" en="Positioning" />
          </span>
          <span className="field-note">原文 / Original</span>
        </div>
        <p className="project-positioning-zh">
          属于「{project.category} / {categoryEnOf(project)}」方向的近期热门开源项目。
        </p>
        <p className="project-positioning" lang="en">
          {project.positioning}
        </p>
      </div>

      <div className="project-field">
        <div className="field-label-row">
          <span className="field-label">
            <Bi zh="核心能力" en="Core Capabilities" />
          </span>
          <span className="field-note">{sourceNote}</span>
        </div>
        <ul className="capability-list" lang="en">
          {project.capabilities.map((capability, index) => (
            <li key={`${project.fullName}-cap-${index}`}>
              <span className="cap-index mono" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>{capability}</span>
            </li>
          ))}
        </ul>
        <p className="project-original-note">
          能力条目保留 README 英文原文，避免机器翻译失真。/ Capability items are kept in the original English from the README.
        </p>
      </div>

      <dl className="project-metrics">
        <div>
          <dt>
            <Bi zh="日增星" en="Daily" block />
          </dt>
          <dd className="metric-accent">{project.dailyGain > 0 ? `+${formatNumber(project.dailyGain)}` : "—"}</dd>
        </div>
        <div>
          <dt>
            <Bi zh="周增星" en="Weekly" block />
          </dt>
          <dd>{project.weeklyGain > 0 ? `+${formatNumber(project.weeklyGain)}` : "—"}</dd>
        </div>
        <div>
          <dt>
            <Bi zh="累计星标" en="Stars" block />
          </dt>
          <dd>{formatNumber(project.stars)}</dd>
        </div>
        <div>
          <dt>
            <Bi zh="复刻" en="Forks" block />
          </dt>
          <dd>{formatNumber(project.forks)}</dd>
        </div>
      </dl>

      <div className="project-foot">
        <div className="project-topics" aria-label="项目主题标签">
          {project.topics.slice(0, 6).map((topic) => (
            <span className="topic" key={`${project.fullName}-${topic}`}>
              #{topic}
            </span>
          ))}
        </div>
        <div className="project-foot-row">
          <span className="project-age">
            {project.ageDays !== null ? `创建约 ${formatNumber(project.ageDays)} 天 / Created ~${formatNumber(project.ageDays)} days ago` : "创建时间未获取 / Created date N/A"} ·
            自创建日均 / avg {formatNumber(project.starsPerDay)} 星/day
          </span>
          <a className="text-link" href={project.url} target="_blank" rel="noopener noreferrer">
            <Bi zh="查看 GitHub 仓库" en="View on GitHub" /> <ArrowUpRight />
            <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
          </a>
        </div>
      </div>
    </article>
  );
}

function CategoryBarChart({ snapshot }: { snapshot: Snapshot }) {
  const bars = snapshot.charts.categoryBars || [];
  const max = Math.max(1, ...bars.map((bar) => bar.candidates));
  return (
    <div className="chart-card">
      <div className="chart-head">
        <div>
          <h3 className="chart-title">
            <Bi zh="候选池主题分布：候选数 vs 入选数" en="Topic mix: candidates vs Top 5 picks" block />
          </h3>
          <p className="chart-unit">单位 / Unit: 个项目 / projects · 统计范围 / Scope: 本期 / this issue {snapshot.poolSize} 个 AI 候选 / AI candidates</p>
        </div>
        <div className="legend" aria-label="图例 / Legend">
          <span className="legend-item">
            <span className="legend-swatch swatch-green" aria-hidden="true" /> <Bi zh="候选数" en="Candidates" />
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-gold" aria-hidden="true" /> <Bi zh="入选 Top 5" en="In Top 5" />
          </span>
        </div>
      </div>

      <div
        className="hbar-chart"
        role="img"
        aria-label={`候选池主题分布。${bars
          .map((bar) => `${bar.category}：候选 ${bar.candidates} 个，入选 ${bar.selected} 个`)
          .join("；")}`}
      >
        {bars.map((bar) => (
          <div className="hbar-row" key={bar.key}>
            <div className="hbar-label">
              <Bi zh={bar.category} en={bar.categoryEn || CATEGORY_EN[bar.key] || bar.category} block />
            </div>
            <div className="hbar-tracks">
              <div className="hbar-track">
                <div className="hbar-fill hbar-fill-candidates" style={{ width: `${(bar.candidates / max) * 100}%` }} />
                <span className="hbar-value mono">{bar.candidates}</span>
              </div>
              <div className="hbar-track">
                <div className="hbar-fill hbar-fill-selected" style={{ width: `${(bar.selected / max) * 100}%` }} />
                <span className="hbar-value mono">{bar.selected}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <details className="data-details">
        <summary>查看图表数据 / View chart data</summary>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">主题 / Topic</th>
                <th scope="col">候选数 / Candidates</th>
                <th scope="col">入选 Top 5 / In Top 5</th>
                <th scope="col">入选率 / Pick rate</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((bar) => (
                <tr key={bar.key}>
                  <th scope="row">
                    <Bi zh={bar.category} en={bar.categoryEn || CATEGORY_EN[bar.key] || bar.category} />
                  </th>
                  <td>{bar.candidates}</td>
                  <td>{bar.selected}</td>
                  <td>{bar.candidates ? `${Math.round((bar.selected / bar.candidates) * 100)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="chart-note">
        主题由本站按项目名称、描述中的关键词自动归类；未命中细分规则的项目计入“其他 AI 项目”。/ Topics are auto-classified from repo names and descriptions; unmatched repos fall under “Other AI Projects”.
      </p>
    </div>
  );
}

function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const fraction = value / 10 ** exponent;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * 10 ** exponent;
}

function CommitTrendChart({ snapshot }: { snapshot: Snapshot }) {
  const trend = snapshot.charts.commitTrend;
  const weeks = trend.weeks || [];
  const series = trend.series || [];
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [containerRef, width] = useElementWidth<HTMLDivElement>();

  useEffect(() => {
    setHidden(new Set());
  }, [snapshot.id]);

  const visibleSeries = series.filter((item) => !hidden.has(item.fullName));
  const compact = width > 0 && width < 560;
  const height = compact ? 230 : 290;
  const margin = { top: 18, right: compact ? 14 : 20, bottom: 30, left: compact ? 38 : 46 };
  const plotWidth = Math.max(10, width - margin.left - margin.right);
  const plotHeight = Math.max(10, height - margin.top - margin.bottom);

  const allValues = visibleSeries.flatMap((item) => item.values);
  const yMax = niceCeil(Math.max(1, ...allValues));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(yMax * ratio));
  const xFor = (index: number) => (weeks.length <= 1 ? margin.left + plotWidth / 2 : margin.left + (index / (weeks.length - 1)) * plotWidth);
  const yFor = (value: number) => margin.top + plotHeight - (Math.max(0, value) / yMax) * plotHeight;
  const labelStep = compact ? 3 : width < 760 ? 2 : 1;

  const toggle = (fullName: string) => {
    setHidden((previous) => {
      const next = new Set(previous);
      if (next.has(fullName)) next.delete(fullName);
      else next.add(fullName);
      return next;
    });
  };

  return (
    <div className="chart-card">
      <div className="chart-head">
        <div>
          <h3 className="chart-title">
            <Bi zh="Top 5 项目近 12 周提交活跃度" en="Commit activity of the Top 5 over the last 12 weeks" block />
          </h3>
          <p className="chart-unit">
            单位 / Unit: 次提交 / 周 (commits/week) · 时间范围 / Range: {weeks[0] || "—"} – {weeks[weeks.length - 1] || "—"}（周起始 / week start）
          </p>
        </div>
      </div>

      <div className="series-legend" aria-label="项目图例，可点击显示或隐藏 / Series legend, click to toggle">
        {series.map((item, index) => {
          const color = SERIES_COLORS[index % SERIES_COLORS.length];
          const isHidden = hidden.has(item.fullName);
          return (
            <button
              key={item.fullName}
              type="button"
              className={isHidden ? "series-toggle is-off" : "series-toggle"}
              aria-pressed={!isHidden}
              onClick={() => toggle(item.fullName)}
              title={isHidden ? `显示 ${item.fullName}` : `隐藏 ${item.fullName}`}
            >
              <span className="legend-swatch" style={{ background: color }} aria-hidden="true" />
              <span>{item.shortName}</span>
            </button>
          );
        })}
      </div>

      {series.length === 0 ? (
        <p className="chart-empty">本期未能获取任何项目的提交活跃度数据。/ No commit activity data was available for this issue.</p>
      ) : (
        <div className="line-chart-wrap" ref={containerRef}>
          {width > 0 && visibleSeries.length > 0 ? (
            <svg
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`近 12 周提交活跃度折线图。${visibleSeries
                .map((item) => `${item.shortName} 最近一周 ${item.values[item.values.length - 1] ?? 0} 次`)
                .join("；")}`}
              className="line-chart"
            >
              {ticks.map((tick) => {
                const y = yFor(tick);
                return (
                  <g key={tick}>
                    <line x1={margin.left} x2={width - margin.right} y1={y} y2={y} className="chart-grid" />
                    <text x={margin.left - 8} y={y + 4} textAnchor="end" className="chart-axis-text">
                      {formatCompact(tick)}
                    </text>
                  </g>
                );
              })}
              {weeks.map((label, index) => {
                if (index % labelStep !== 0 && index !== weeks.length - 1) return null;
                return (
                  <text key={`${label}-${index}`} x={xFor(index)} y={height - 8} textAnchor="middle" className="chart-axis-text">
                    {label}
                  </text>
                );
              })}
              {visibleSeries.map((item) => {
                const originalIndex = series.findIndex((entry) => entry.fullName === item.fullName);
                const color = SERIES_COLORS[originalIndex % SERIES_COLORS.length];
                const points = item.values.map((value, index) => `${xFor(index)},${yFor(value)}`).join(" ");
                const lastIndex = item.values.length - 1;
                return (
                  <g key={item.fullName}>
                    <polyline points={points} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
                    {lastIndex >= 0 ? <circle cx={xFor(lastIndex)} cy={yFor(item.values[lastIndex])} r="3.4" fill={color} stroke="#ffffff" strokeWidth="1.5" /> : null}
                  </g>
                );
              })}
            </svg>
          ) : (
            <div className="chart-placeholder" style={{ height }}>
              {visibleSeries.length === 0 ? "所有项目均已隐藏，点击上方图例重新显示。/ All projects are hidden. Click a legend item to show a line." : "正在绘制趋势图… / Drawing chart…"}
            </div>
          )}
        </div>
      )}

      {trend.partialLastWeek ? (
        <p className="chart-note">
          最后一周（{weeks[weeks.length - 1]} 起）为进行中的自然周，提交次数可能尚未完整。/ The last week starting {weeks[weeks.length - 1]} is still in progress, so its count may be incomplete.
        </p>
      ) : null}

      <details className="data-details">
        <summary>查看图表数据表 / View data table</summary>
        <div className="table-wrap">
          <table className="data-table data-table-trend">
            <thead>
              <tr>
                <th scope="col">周起始 / Week</th>
                {series.map((item) => (
                  <th scope="col" key={item.fullName}>
                    {item.shortName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week, weekIndex) => (
                <tr key={`${week}-${weekIndex}`}>
                  <th scope="row">{week}</th>
                  {series.map((item) => (
                    <td key={`${item.fullName}-${week}`}>{item.values[weekIndex] ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function MethodologySection({ snapshot }: { snapshot: Snapshot }) {
  const failures = snapshot.meta.failures || [];
  const sources = snapshot.meta.sources || [];
  const weights = snapshot.meta.scoring?.weights || { primary: 0.6, weekly: 0.15, stars: 0.17, forks: 0.08 };
  const wPrimary = weights.primary ?? weights.weeklyGain ?? 0.6;
  const wWeekly = weights.weekly ?? 0.15;
  const wStars = weights.stars ?? 0.17;
  const wForks = weights.forks ?? 0.08;
  return (
    <section id="methodology" className="report-section" aria-labelledby="methodology-title">
      <SectionKicker num="05">
        <Bi zh="研究方法" en="Methodology" />
      </SectionKicker>
      <h2 id="methodology-title" className="section-title">
        <Bi zh="热度是怎么算出来的" en="How the heat score is calculated" block />
      </h2>
      <p className="section-intro">
        本站不使用 GitHub 官方排名，也不做人工改写。每天从日榜找“正在升温”的项目，再用精选主题查询补充游戏、硬件、论文、书籍与趣闻；每一步都是可复核的自动规则，抓取失败会如实记录。
        <span className="bi-en" lang="en">
          {" "}
          / We do not use an official GitHub ranking or rewrite projects by hand. Each day we find what is heating up on the daily charts, then use curated topic searches to add games, hardware, papers, books and curiosities. Every step is an auditable rule, and failed fetches are logged.
        </span>
      </p>

      <div className="method-grid">
        <div className="method-step">
          <span className="mono method-num">STEP 01</span>
          <h3>
            <Bi zh="抓取日榜与周榜" en="Fetch daily & weekly charts" block />
          </h3>
          <p>读取 GitHub Trending 日榜与周榜（综合 + Python、TypeScript、Rust、Go、Jupyter Notebook、C++、Shell），日榜决定当日热度，周榜补充周增星。</p>
          <p className="en-copy" lang="en">
            Reads GitHub Trending daily and weekly pages (overall plus Python, TypeScript, Rust, Go, Jupyter Notebook, C++ and Shell). Daily charts drive today's momentum; weekly charts add weekly gain.
          </p>
        </div>
        <div className="method-step">
          <span className="mono method-num">STEP 02</span>
          <h3>
            <Bi zh="精选主题查询" en="Curated topic searches" block />
          </h3>
          <p>用 GitHub Search 补充 AI 生成、游戏、硬件、论文、书籍、趣闻等主题的近期高星项目；排除成人内容、刷量推广、盗版工具与归档仓库。</p>
          <p className="en-copy" lang="en">
            Uses GitHub Search to add recent, high-star projects in AI-generated work, games, hardware, papers, books and fun topics; excludes adult content, engagement spam, piracy tools and archived repos.
          </p>
        </div>
        <div className="method-step">
          <span className="mono method-num">STEP 03</span>
          <h3>
            <Bi zh="计算热度分" en="Score the heat" block />
          </h3>
          <p>
            对候选池内的增星速度（日榜实际日增星，或精选项目的创建以来日均星标）、周增星、累计星标、复刻数分别做对数归一化，再按{" "}
            {Math.round(wPrimary * 100)}% / {Math.round(wWeekly * 100)}% / {Math.round(wStars * 100)}% / {Math.round(wForks * 100)}% 加权合成 0–100 分。
          </p>
          <p className="en-copy" lang="en">
            Log-normalizes star momentum (actual daily gain on the daily chart, or average stars/day since creation for curated picks), weekly gain, total stars and forks, then combines them at{" "}
            {Math.round(wPrimary * 100)}% / {Math.round(wWeekly * 100)}% / {Math.round(wStars * 100)}% / {Math.round(wForks * 100)}% into a 0–100 score.
          </p>
        </div>
        <div className="method-step">
          <span className="mono method-num">STEP 04</span>
          <h3>
            <Bi zh="主题多样性选品与补全" en="Diverse selection & enrichment" block />
          </h3>
          <p>先取热度分第 1 名，再按日期轮换主题顺序挑选不同方向的项目，尽量让 5 张卡片覆盖 5 个主题；随后读取 README 提取核心能力，并抓取近 12 周提交统计绘制趋势。</p>
          <p className="en-copy" lang="en">
            Takes the top project by heat score, then rotates through themes by date to pick different directions, aiming for five picks across five themes. It then extracts capabilities from the README and fetches 12 weeks of public commit counts for the trend chart.
          </p>
        </div>
      </div>

      <div className="formula-box">
        <span className="field-label">
          <Bi zh="热度分公式" en="Heat score formula" />
        </span>
        <p className="formula-text">
          热度分 / Heat = 100 × ( 0.60 × 增星归一化 / gain + 0.15 × 周增星归一化 / weekly + 0.17 × 累计星标归一化 / stars + 0.08 × 复刻数归一化 / forks )
        </p>
        <p className="formula-note">
          未进入周榜的精选项目，周增星按“日均星标 × 7”估算参与打分，但页面展示时仍标为“—”，不虚构实际周增星。
          <span className="en-copy" lang="en">
            For curated projects not on the weekly chart, weekly gain is estimated as average stars/day × 7 for scoring only; the card still shows “—” rather than inventing an actual weekly gain.
          </span>
        </p>
      </div>

      <div className="method-status">
        <p>
          <strong>本期抓取 / This issue:</strong> {snapshot.stats.sourcesFetched}/{snapshot.stats.sourcesTotal} 个数据源成功 / sources succeeded，收集 /{" "}
          {snapshot.poolSize} 个候选 / candidates，覆盖 {snapshot.stats.themeCount ?? "—"} 个入选主题 / selected themes，按热度与主题多样性选出 5 个 / five picks by heat and theme diversity.
          {failures.length > 0
            ? ` 有 ${failures.length} 项补充数据未取到 / supplementary items unavailable: ${failures.map((item) => item.source).join("、")}。`
            : " 所有补充数据均已取到 / all supplementary data was fetched."}
        </p>
        {sources.length > 0 ? (
          <details className="data-details">
            <summary>查看本次抓取的数据源明细 / View source details</summary>
            <ul className="source-detail-list">
              {sources.map((source) => (
                <li key={source.label}>
                  <span>{source.label}</span>
                  <span className="mono">{source.count} 条 / items</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </section>
  );
}

function HistorySection({ feed }: { feed: FeedResponse }) {
  const { history, runs } = feed;
  return (
    <section id="history" className="report-section" aria-labelledby="history-title">
      <SectionKicker num="06">
        <Bi zh="更新记录" en="Update Log" />
      </SectionKicker>
      <h2 id="history-title" className="section-title">
        <Bi zh="每日快照与抓取日志" en="Daily snapshots & fetch logs" block />
      </h2>
      <p className="section-intro">
        每次成功抓取都会保存一份快照；历史快照会随每日更新累积。失败或跳过不会覆盖上一份有效快照。
        <span className="bi-en" lang="en">
          {" "}
          / Every successful fetch saves a snapshot and history accumulates daily. Failed or skipped runs never overwrite the last valid snapshot.
        </span>
      </p>

      <div className="history-grid">
        <div className="history-panel">
          <h3 className="sub-title">
            <Bi zh="历史快照" en="Snapshot history" block />
          </h3>
          {history.length === 0 ? (
            <p className="muted-text">暂无历史快照。/ No snapshots yet.</p>
          ) : (
            <ol className="history-list">
              {history.map((item) => (
                <li key={item.id}>
                  <div className="history-date">
                    <span className="mono">{formatShortDateTime(item.fetchedAt)}</span>
                    <span className={`trigger-badge trigger-${item.trigger}`}>{triggerLabel(item.trigger)}</span>
                  </div>
                  <div className="history-main">
                    <strong>{item.topRepo || "—"}</strong>
                    <span>
                      {(item.gainMode || "weekly") === "daily" ? "增星合计 / Combined gain" : "周增星合计 / Combined weekly gain"}{" "}
                      {formatNumber(item.totalGain ?? item.totalWeeklyGain)} · 候选 / candidates {item.poolSize}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="history-panel">
          <h3 className="sub-title">
            <Bi zh="最近抓取任务" en="Recent fetch runs" block />
          </h3>
          {runs.length === 0 ? (
            <p className="muted-text">暂无抓取任务记录。/ No fetch runs yet.</p>
          ) : (
            <ol className="run-list">
              {runs.map((run) => (
                <li key={run.id}>
                  <div className="run-head">
                    <span className="mono">{formatShortDateTime(run.startedAt)}</span>
                    <span className={`run-status run-${run.status}`}>{runStatusLabel(run.status)}</span>
                  </div>
                  <div className="run-main">
                    <span>{triggerLabel(run.trigger)}</span>
                    <span>{run.message || (run.status === "running" ? "正在抓取 GitHub 数据… / Fetching GitHub data…" : "—")}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}

function SourcesSection({
  snapshot,
  schedule,
  isStatic,
  autoUpdateEnabled,
  autoUpdate,
}: {
  snapshot: Snapshot;
  schedule: Schedule;
  isStatic: boolean;
  autoUpdateEnabled: boolean;
  autoUpdate?: FeedResponse["autoUpdate"];
}) {
  return (
    <section id="sources" className="report-section" aria-labelledby="sources-title">
      <SectionKicker num="07">
        <Bi zh="数据来源" en="Sources & Notes" />
      </SectionKicker>
      <h2 id="sources-title" className="section-title">
        <Bi zh="来源、口径与边界" en="Sources, definitions and limits" block />
      </h2>
      <p className="section-intro">
        本页展示的是抓取时点的 GitHub 公开数据，不是预置演示数据，也不是 GitHub 官方榜单。下面的说明决定了你应该如何理解这些数字。
        <span className="bi-en" lang="en">
          {" "}
          / This page shows public GitHub data captured at fetch time. It is not preloaded demo data and not an official GitHub ranking. The notes below explain how to read the numbers.
        </span>
      </p>

      <div className="source-grid">
        <div className="source-card">
          <h3>
            <Bi zh="公开数据源" en="Public data sources" block />
          </h3>
          <ul className="link-list">
            <li>
              <a href="https://github.com/trending" target="_blank" rel="noopener noreferrer">
                GitHub Trending <ArrowUpRight />
                <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
              </a>
              <span>
                日榜与周榜（综合 + 7 个语言页），提供累计星标、复刻数、当日新增与本周新增星标。
                <span className="en-copy" lang="en">
                  Daily and weekly charts (overall plus seven language pages), providing total stars, forks, daily gain and weekly gain.
                </span>
              </span>
            </li>
            <li>
              <a href="https://github.com/search" target="_blank" rel="noopener noreferrer">
                <Bi zh="GitHub Search 精选主题" en="GitHub Search curated topics" /> <ArrowUpRight />
                <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
              </a>
              <span>
                按 AI 生成、游戏、硬件、论文、书籍、趣闻等主题检索近期高星项目，补充日榜之外的有趣发现。
                <span className="en-copy" lang="en">
                  Searches recent high-star projects by topics such as AI-generated work, games, hardware, papers, books and fun, adding interesting finds beyond the daily charts.
                </span>
              </span>
            </li>
            <li>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer">
                <Bi zh="GitHub 仓库页面与 README" en="GitHub repo pages & README" /> <ArrowUpRight />
                <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
              </a>
              <span>
                提供创建时间、主题标签、仓库描述与功能说明；能力条目优先摘自 README。
                <span className="en-copy" lang="en">
                  Provide creation dates, topics, descriptions and feature notes; capabilities are taken from the README first.
                </span>
              </span>
            </li>
            <li>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer">
                <Bi zh="GitHub 仓库提交活跃度" en="GitHub commit activity" /> <ArrowUpRight />
                <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
              </a>
              <span>
                提供近 12 周公开提交次数，用于绘制活跃趋势；最后一周可能尚未结束。
                <span className="en-copy" lang="en">
                  Public weekly commit counts for the last 12 weeks power the trend chart; the last week may still be in progress.
                </span>
              </span>
            </li>
          </ul>
        </div>
        <div className="source-card">
          <h3>
            <Bi zh="使用边界" en="How to use these numbers" block />
          </h3>
          <ul className="plain-list">
            <li>
              热度分与主题分类是本站自动规则，不代表 GitHub 官方立场，也不构成投资、采购或技术选型建议。
              <span className="en-copy" lang="en">Heat scores and topics are our own rules, not GitHub’s position, and not investment, procurement or technology-selection advice.</span>
            </li>
            <li>
              周增星反映短期关注度，不等同于代码质量、安全性、许可证合规或长期维护能力。
              <span className="en-copy" lang="en">Weekly star gain reflects short-term attention, not code quality, security, license compliance or long-term maintainability.</span>
            </li>
            <li>
              项目定位与核心能力摘自仓库 description / README，版权归各项目作者；英文原文未做翻译改写。
              <span className="en-copy" lang="en">Positioning and capabilities come from repo descriptions and READMEs and remain the property of their authors; English source text is kept as-is rather than machine-translated.</span>
            </li>
            <li>
              数据为抓取时点快照，之后可能变化；如数据源失败，页面会显示失败记录或空状态，不会伪造项目。
              <span className="en-copy" lang="en">Data is a point-in-time snapshot and may change; failed sources are logged or shown as empty states, never replaced with invented projects.</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="schedule-note">
        <div>
          <span className="field-label">
            {autoUpdateEnabled ? <Bi zh="自动更新机制" en="Update mechanism" /> : isStatic ? <Bi zh="更新状态" en="Update status" /> : <Bi zh="自动更新机制" en="Update mechanism" />}
          </span>
          {autoUpdateEnabled ? (
            <p>
              GitHub Actions 每天 08:17（北京时间，UTC 00:17）运行抓取脚本，更新 <code>public/data/feed.json</code> 并提交到仓库，随后重新构建并部署到 GitHub Pages；也可以在 Actions 页面手动触发。
              下次自动更新：<strong>{formatDateTime(schedule.nextRefreshAt)}</strong>（北京时间）。
              {autoUpdate?.repoUrl ? (
                <>
                  {" "}
                  <a href={autoUpdate.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-link">
                    <Bi zh="查看仓库与提交记录" en="View repo & commits" /> <ArrowUpRight />
                    <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
                  </a>
                </>
              ) : null}
              <span className="en-copy" lang="en">
                GitHub Actions runs the fetch script daily at 08:17 Beijing time (00:17 UTC), updates and commits public/data/feed.json, then rebuilds and deploys to GitHub Pages. You can also trigger it manually on the Actions page. Next run:{" "}
                {formatDateTime(schedule.nextRefreshAt)} (Beijing).
              </span>
            </p>
          ) : isStatic ? (
            <p>
              当前站点以<strong>静态快照</strong>发布，展示最近一次构建时抓取的真实数据，不会自动变化。每日 08:17（北京时间）自动抓取需要数据库与函数后端，当前套餐仅支持静态站点，因此尚未启用；升级并启用后端后可恢复。
              <span className="en-copy" lang="en">
                This site is published as a static snapshot of the latest build-time fetch and does not change automatically. Daily auto-updates require a database and function backend, which are not enabled on the current plan.
              </span>
            </p>
          ) : (
            <p>
              Qoder 云端自动化每天 08:17（北京时间）调用本站刷新接口并核对返回的 5 个项目；站内“立即更新”按钮在 20 分钟冷却后可手动触发。
              下次自动更新：<strong>{formatDateTime(schedule.nextRefreshAt)}</strong>（北京时间）。
              <span className="en-copy" lang="en">
                A Qoder cloud automation calls the refresh endpoint daily at 08:17 Beijing time and checks the five returned projects; the on-site refresh button is available after a 20-minute cooldown. Next run:{" "}
                {formatDateTime(schedule.nextRefreshAt)} (Beijing).
              </span>
            </p>
          )}
        </div>
        <div>
          <span className="field-label">
            <Bi zh="本期快照" en="This snapshot" />
          </span>
          <p>
            抓取时间 / Fetched at {formatDateTime(snapshot.fetchedAt)}（北京时间 / Beijing） · 触发方式 / Trigger {triggerLabel(snapshot.trigger)} · 方法版本 / Method v
            {snapshot.meta.methodVersion || "1.0"}
          </p>
        </div>
      </div>
    </section>
  );
}

function ReportView({
  feed,
  snapshot,
  schedule,
  activeSection,
  refreshing,
  isStatic,
  onRefresh,
  onDownload,
  onPrint,
  onNavigate,
  mobileTocRef,
}: {
  feed: FeedResponse;
  snapshot: Snapshot;
  schedule: Schedule;
  activeSection: string;
  refreshing: boolean;
  isStatic: boolean;
  onRefresh: () => void;
  onDownload: () => void;
  onPrint: () => void;
  onNavigate: () => void;
  mobileTocRef: RefObject<HTMLDetailsElement | null>;
}) {
  const { stats, insights } = snapshot;
  const autoUpdate = feed.autoUpdate;
  const autoUpdateEnabled = isStatic && autoUpdate?.enabled === true;
  const topProject = snapshot.projects[0];
  const topCategoryCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const project of snapshot.projects) counts.set(project.category, (counts.get(project.category) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  }, [snapshot.projects]);
  const topCategoryPool = useMemo(
    () => snapshot.charts.categoryBars.find((bar) => bar.category === stats.topCategory)?.candidates ?? 0,
    [snapshot.charts.categoryBars, stats.topCategory],
  );

  const mobileTools = (
    <div className="mobile-tools no-print">
      <div className="mobile-tools-info">
        <span className="field-label">
          {autoUpdateEnabled ? <Bi zh="下次自动更新" en="Next auto-update" /> : isStatic ? <Bi zh="静态快照" en="Static snapshot" /> : <Bi zh="下次自动更新" en="Next auto-update" />}
        </span>
        <strong>{formatDateTime(isStatic && !autoUpdateEnabled ? snapshot.fetchedAt : schedule.nextRefreshAt)}</strong>
        <span className="muted-text">
          {autoUpdateEnabled
            ? "GitHub Actions · 每天 08:17（北京时间）/ daily at 08:17 Beijing"
            : isStatic
              ? "自动更新未启用 / auto-update disabled"
              : `${schedule.label} / daily at 08:17 Beijing`}
        </span>
      </div>
      {isStatic ? (
        <button type="button" className="btn btn-outline" onClick={onDownload}>
          <DownloadIcon />
          <Bi zh="下载 CSV" en="Download CSV" />
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing}>
          <RefreshIcon spinning={refreshing} />
          {refreshing ? "抓取中… / Fetching…" : "立即更新 / Refresh"}
        </button>
      )}
    </div>
  );

  return (
    <div className="report-container">
      <Hero snapshot={snapshot} schedule={schedule} isStatic={isStatic} autoUpdateEnabled={autoUpdateEnabled} />

      {isStatic && autoUpdateEnabled ? (
        <div className="static-banner is-live" role="note">
          <span className="static-badge is-live mono">GITHUB PAGES</span>
          <p>
            本站由 GitHub Pages 托管，GitHub Actions 每天 08:17（北京时间）自动抓取 GitHub 数据、提交快照并重新部署。当前快照抓取于{" "}
            <strong>{formatDateTime(snapshot.fetchedAt)}（北京时间）</strong>。
            {autoUpdate?.actionsUrl ? (
              <a href={autoUpdate.actionsUrl} target="_blank" rel="noopener noreferrer" className="inline-link">
                <Bi zh="查看 Actions 运行记录" en="View Actions runs" /> <ArrowUpRight />
                <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
              </a>
            ) : null}
            <span className="en-copy" lang="en">
              Hosted on GitHub Pages. GitHub Actions fetches GitHub data daily at 08:17 Beijing time, commits the snapshot and redeploys. This snapshot was fetched at{" "}
              {formatDateTime(snapshot.fetchedAt)} (Beijing).
            </span>
          </p>
        </div>
      ) : isStatic ? (
        <div className="static-banner" role="note">
          <span className="static-badge mono">STATIC SNAPSHOT</span>
          <p>
            当前为静态快照模式：页面展示 <strong>{formatDateTime(snapshot.fetchedAt)}（北京时间）</strong> 抓取的真实 GitHub 数据，不会自动更新。
            每日 08:17 自动抓取需要数据库与函数后端，当前套餐仅支持静态站点，因此尚未启用。
            <span className="en-copy" lang="en">
              Static snapshot mode: this page shows real GitHub data fetched at {formatDateTime(snapshot.fetchedAt)} (Beijing) and does not update automatically. Daily 08:17 updates need a database and function backend, which are not enabled on the current plan.
            </span>
          </p>
        </div>
      ) : null}

      <div className="mobile-only no-print">
        <details className="mobile-toc" ref={mobileTocRef}>
          <summary>
            <span className="mobile-toc-title">
              <span className="mono">目录 / Contents</span>
            </span>
            <span className="mobile-toc-meta">
              {TOC_ITEMS.length} 节 / sections <ChevronDown />
            </span>
          </summary>
          <nav aria-label="移动端章节目录 / Mobile table of contents">
            <TocList active={activeSection} onNavigate={onNavigate} />
          </nav>
        </details>
        {mobileTools}
      </div>

      <div className="report-grid">
        <aside className="report-left" aria-label="执行摘要与洞察 / Executive summary and insights">
          <section id="summary" className="report-section summary-section" aria-labelledby="summary-title">
            <SectionKicker num="01">
              <Bi zh="摘要与洞察" en="Summary & Insights" />
            </SectionKicker>
            <h2 id="summary-title" className="sr-only">
              执行摘要与洞察 / Executive summary and insights
            </h2>
            <div className="lede">
              <p>
                <span className="dropcap" aria-hidden="true">
                  截
                </span>
                至 {formatDate(snapshot.fetchedAt)}，我们从 GitHub Trending 日榜与精选主题查询中收集了 {snapshot.poolSize} 个开源项目。本期 Top 5 覆盖{" "}
                {stats.themeCount ?? new Set(snapshot.projects.map((project) => project.category)).size} 个主题，合计增星{" "}
                {formatNumber(stats.totalGain ?? stats.totalWeeklyGain)}，{stats.topRepo || stats.topWeeklyGainRepo} 以{" "}
                {formatNumber(stats.topGain ?? stats.topWeeklyGain)} 的热度增量领跑；入选方向包括{" "}
                {[...new Set(snapshot.projects.map((project) => project.category))].join("、")}。
              </p>
              <p className="bi-en" lang="en">
                Through {formatDate(snapshot.fetchedAt)}, we collected {snapshot.poolSize} open-source projects from GitHub Trending daily charts and curated topic
                searches. This issue's Top 5 span {stats.themeCount ?? new Set(snapshot.projects.map((project) => project.category)).size} themes and add up to{" "}
                {formatNumber(stats.totalGain ?? stats.totalWeeklyGain)} stars in momentum, led by {stats.topRepo || stats.topWeeklyGainRepo} with{" "}
                {formatNumber(stats.topGain ?? stats.topWeeklyGain)}. The mix includes{" "}
                {[...new Set(snapshot.projects.map((project) => categoryEnOf(project)))].join(", ")}.
              </p>
            </div>

            <ol className="insight-list">
              {insights.map((insight) => {
                const en = insightEn(insight, snapshot);
                return (
                  <li key={insight.index} className="insight-item">
                    <span className="mono insight-num">{insight.index}</span>
                    <div>
                      <h3>
                        <Bi zh={insight.title} en={en.title} block />
                      </h3>
                      <BiBlock zh={insight.body} en={en.body} />
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="takeaways">
              <div className="takeaways-head">
                <h3>
                  <Bi zh="三点速读" en="Quick Read" />
                </h3>
                <span className="mono">3 TAKEAWAYS</span>
              </div>
              <div className="takeaway-row">
                <span className="takeaway-tag tag-lead">
                  <Bi zh="领跑" en="Lead" />
                </span>
                <BiBlock
                  zh={
                    <>
                      <strong>{topProject?.fullName}</strong>{" "}
                      {(topProject?.dailyGain ?? 0) > 0
                        ? `今日新增 ${formatNumber(topProject?.dailyGain ?? 0)} 星`
                        : `自创建以来日均约 ${formatNumber(topProject?.starsPerDay ?? 0)} 星`}
                      ，累计星标 {formatNumber(topProject?.stars ?? 0)}，综合热度分 {topProject?.heatScore}，归类为「{topProject?.category}」。
                    </>
                  }
                  en={
                    <>
                      <strong>{topProject?.fullName}</strong>{" "}
                      {(topProject?.dailyGain ?? 0) > 0
                        ? `added ${formatNumber(topProject?.dailyGain ?? 0)} stars today`
                        : `averages about ${formatNumber(topProject?.starsPerDay ?? 0)} stars/day since creation`}
                      , with {formatNumber(topProject?.stars ?? 0)} total stars, a heat score of {topProject?.heatScore}, in {topProject ? categoryEnOf(topProject) : "open source"}.
                    </>
                  }
                />
              </div>
              <div className="takeaway-row">
                <span className="takeaway-tag tag-watch">
                  <Bi zh="观察" en="Watch" />
                </span>
                <BiBlock
                  zh={
                    <>
                      本期 5 个项目覆盖 <strong>{stats.themeCount ?? new Set(snapshot.projects.map((project) => project.category)).size} 个主题</strong>：
                      {[...new Set(snapshot.projects.map((project) => project.category))].join("、")}。候选池共 {snapshot.poolSize} 个，其中最拥挤的是{" "}
                      {snapshot.charts.categoryBars[0]?.category || stats.topCategory}（{snapshot.charts.categoryBars[0]?.candidates || 0} 个）。
                    </>
                  }
                  en={
                    <>
                      The five picks span <strong>{stats.themeCount ?? new Set(snapshot.projects.map((project) => project.category)).size} themes</strong>:{" "}
                      {[...new Set(snapshot.projects.map((project) => categoryEnOf(project)))].join(", ")}. The candidate pool has {snapshot.poolSize} projects; the
                      most crowded theme is {snapshot.charts.categoryBars[0]?.categoryEn || CATEGORY_EN[snapshot.charts.categoryBars[0]?.key || "other"]} (
                      {snapshot.charts.categoryBars[0]?.candidates || 0} candidates).
                    </>
                  }
                />
              </div>
              <div className="takeaway-row">
                <span className="takeaway-tag tag-note">
                  <Bi zh="提示" en="Note" />
                </span>
                <BiBlock
                  zh={
                    <>
                      <strong>热度不是质量分。</strong>周增星受传播与话题效应影响，采用前请结合 README、许可证与提交活跃度一起判断。
                    </>
                  }
                  en={
                    <>
                      <strong>Heat is not quality.</strong> Weekly star gains are shaped by attention and buzz; check the README, license and commit activity before adopting a project.
                    </>
                  }
                />
              </div>
            </div>
          </section>
        </aside>

        <main id="main-content" className="report-center">
          <KpiStrip snapshot={snapshot} />

          <section id="top5" className="report-section" aria-labelledby="top5-title">
            <SectionKicker num="02">
              <Bi zh="今日 Top 5" en="Today's Top 5" />
            </SectionKicker>
            <div className="section-head-row">
              <h2 id="top5-title" className="section-title">
                <Bi zh="今天值得看的五个开源项目" en="Five open-source projects worth a look today" block />
              </h2>
              <span className="section-meta mono">按热度分排序 / Sorted by heat score</span>
            </div>
            <p className="section-intro">
              每天先取热度最高的 1 个项目，再按主题轮换挑选 AI 工具、创意网页、游戏、硬件、论文、书籍、趣闻与实用工具等不同方向，尽量让 5 张卡片覆盖 5 个主题。
              <span className="bi-en" lang="en">
                {" "}
                / Each day we take the hottest project, then rotate through themes — AI tools, creative web, games, hardware, papers, books, curiosities and handy tools — aiming for five picks across five themes.
              </span>
            </p>
            <div className="project-list">
              {snapshot.projects.map((project) => (
                <ProjectCard key={`${snapshot.id}-${project.fullName}`} project={project} />
              ))}
            </div>
          </section>

          <section id="themes" className="report-section" aria-labelledby="themes-title">
            <SectionKicker num="03">
              <Bi zh="主题分布" en="Topic Mix" />
            </SectionKicker>
            <h2 id="themes-title" className="section-title">
              <Bi zh="今天有哪些方向？" en="Which themes made the cut?" block />
            </h2>
            <p className="section-intro">
              把本期日榜与精选候选按主题归类，再对照最终入选的 5 个项目，可以看到今天的热度集中在哪些方向，以及哪些有趣方向被选中。
              <span className="bi-en" lang="en">
                {" "}
                / Grouping daily trending and curated candidates by theme and comparing them with the final five shows where attention is concentrated — and which interesting directions made the cut.
              </span>
            </p>
            <CategoryBarChart snapshot={snapshot} />
          </section>

          <section id="activity" className="report-section" aria-labelledby="activity-title">
            <SectionKicker num="04">
              <Bi zh="活跃趋势" en="Activity Trend" />
            </SectionKicker>
            <h2 id="activity-title" className="section-title">
              <Bi zh="谁在持续写代码？" en="Who keeps shipping code?" block />
            </h2>
            <p className="section-intro">
              星标说明“被看见”，提交活跃度说明“还在推进”。点击图例可以单独隐藏或显示某个项目的折线。
              <span className="bi-en" lang="en">
                {" "}
                / Stars show who is being noticed; commit activity shows who is still shipping. Click a legend item to hide or show a project's line.
              </span>
            </p>
            <CommitTrendChart snapshot={snapshot} />
          </section>

          <MethodologySection snapshot={snapshot} />
          <HistorySection feed={feed} />
          <SourcesSection
            snapshot={snapshot}
            schedule={schedule}
            isStatic={isStatic}
            autoUpdateEnabled={autoUpdateEnabled}
            autoUpdate={autoUpdate}
          />
        </main>

        <aside className="report-right no-print" aria-label="章节目录与快捷操作 / Contents and quick actions">
          <div className="side-sticky">
            <nav className="toc" aria-label="章节目录 / Table of contents">
              <p className="side-heading mono">CONTENTS / 目录</p>
              <TocList active={activeSection} />
            </nav>

            <div className="side-card schedule-card">
              <p className="side-heading mono">{autoUpdateEnabled ? "AUTO UPDATE / 自动更新" : isStatic ? "STATIC SNAPSHOT / 静态快照" : "AUTO UPDATE / 自动更新"}</p>
              <p className="side-schedule-label">
                {autoUpdateEnabled ? <Bi zh="下次自动更新" en="Next auto-update" /> : isStatic ? <Bi zh="最近抓取快照" en="Latest snapshot" /> : <Bi zh="下次自动更新" en="Next auto-update" />}
              </p>
              <p className="side-schedule-time">
                {formatDateTime(isStatic && !autoUpdateEnabled ? snapshot.fetchedAt : schedule.nextRefreshAt)}
              </p>
              <p className="side-schedule-tz">
                {autoUpdateEnabled
                  ? "北京时间 / Beijing · GitHub Actions"
                  : isStatic
                    ? "北京时间 / Beijing · 自动更新未启用 / auto-update off"
                    : `北京时间 / Beijing · ${schedule.label}`}
              </p>
              <p className="side-last">
                {autoUpdateEnabled
                  ? `由 GitHub Actions 定时抓取、提交快照并部署。最近抓取：${formatDateTime(snapshot.fetchedAt)}。/ Scheduled fetch, commit and deploy by GitHub Actions. Last fetched: ${formatDateTime(snapshot.fetchedAt)}.`
                  : isStatic
                    ? "当前套餐仅支持静态站点；启用数据库与函数后端后可恢复每日 08:17 自动抓取。/ Static-only plan; enable a database and function backend to restore daily 08:17 updates."
                    : `最近抓取：${formatDateTime(snapshot.fetchedAt)}（${triggerLabel(snapshot.trigger)}）/ Last fetched: ${formatDateTime(snapshot.fetchedAt)}`}
              </p>
              {autoUpdateEnabled && autoUpdate?.actionsUrl ? (
                <a className="side-link" href={autoUpdate.actionsUrl} target="_blank" rel="noopener noreferrer">
                  <Bi zh="查看 Actions 运行记录" en="View Actions runs" /> <ArrowUpRight />
                  <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
                </a>
              ) : null}
              {isStatic ? null : (
                <button type="button" className="btn btn-primary btn-block" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing}>
                  <RefreshIcon spinning={refreshing} />
                  {refreshing ? "正在抓取 GitHub… / Fetching…" : "立即更新 / Refresh"}
                </button>
              )}
              <button type="button" className="btn btn-outline btn-block" onClick={onDownload}>
                <DownloadIcon />
                <Bi zh="下载 CSV" en="CSV" />
              </button>
              <button type="button" className="btn btn-outline btn-block" onClick={onPrint}>
                <PrintIcon />
                <Bi zh="打印" en="Print / PDF" />
              </button>
            </div>

            <div className="side-card side-note">
              <p className="side-heading mono">DATA NOTE / 数据说明</p>
              <p>
                热度分与主题分类为本站自动规则生成，不代表 GitHub 官方排名。项目定位与能力摘自公开仓库描述与 README，数据为抓取时点快照。
                <span className="en-copy" lang="en">
                  Heat scores and topics are generated by our own rules, not an official GitHub ranking. Positioning and capabilities come from public repo descriptions and READMEs; data is a point-in-time snapshot.
                </span>
              </p>
            </div>
          </div>
        </aside>
      </div>

      <footer className="report-footer">
        <span>每日雷达 / Daily Radar · 当前栏目 / Current section: GitHub 热门 AI 项目 / Top GitHub AI Projects</span>
        <span className="footer-meta">
          {autoUpdate?.repoUrl ? (
            <a href={autoUpdate.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-link">
              <Bi zh="GitHub 仓库" en="GitHub repo" /> <ArrowUpRight />
              <span className="sr-only">（在新窗口打开 / opens in new tab）</span>
            </a>
          ) : null}
          <span className="mono">SNAPSHOT {snapshot.id.slice(0, 8).toUpperCase()}</span>
        </span>
      </footer>
    </div>
  );
}

export default function App() {
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [activeSection, setActiveSection] = useState("summary");
  const mobileTocRef = useRef<HTMLDetailsElement | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchFeed();
      setFeed(data);
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : "读取数据失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const snapshot = feed?.snapshot ?? null;
  const schedule = feed?.schedule ?? snapshot?.meta?.schedule ?? null;
  const isStatic = feed?.mode === "static";
  const autoUpdateEnabled = isStatic && feed?.autoUpdate?.enabled === true;

  useEffect(() => {
    if (!snapshot) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) setActiveSection(visible[0].target.id);
      },
      { rootMargin: "-12% 0px -68% 0px", threshold: [0, 0.1, 0.3, 0.6] },
    );
    for (const item of TOC_ITEMS) {
      const element = document.getElementById(item.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [snapshot?.id]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    setNotice(null);
    try {
      const result: RefreshResponse = await refreshFeed();
      if (result.ok && result.skipped) {
        const text =
          result.reason === "cooldown"
            ? `刚刚已经更新过，${Math.max(1, Math.ceil((result.retryAfterSeconds || 0) / 60))} 分钟后可再次手动抓取。`
            : "今天的定时抓取已经完成，稍后会自动更新下一期。";
        setNotice({ kind: "info", text });
        if (result.snapshot) {
          setFeed((previous) => {
            if (!previous) return previous;
            return {
              ...previous,
              schedule: result.schedule || previous.schedule,
              snapshot: result.snapshot || previous.snapshot,
            };
          });
        }
      } else if (result.ok && result.snapshot) {
        setNotice({
          kind: "success",
          text: `更新完成：抓到 ${result.snapshot.projects.length} 个 AI 项目，数据时间为 ${formatTime(result.snapshot.fetchedAt)}（北京时间）。`,
        });
        try {
          const nextFeed = await fetchFeed();
          setFeed(nextFeed);
        } catch {
          setFeed((previous) => {
            if (!previous) return previous;
            return {
              ...previous,
              schedule: result.schedule || previous.schedule,
              snapshot: result.snapshot || previous.snapshot,
            };
          });
        }
      } else {
        setNotice({ kind: "error", text: result.message || "更新失败，请稍后再试。" });
      }
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof ApiError ? error.message : "更新失败，请稍后重试。",
      });
    } finally {
      setRefreshing(false);
    }
  }, [refreshing]);

  const handleDownload = useCallback(() => {
    if (snapshot) downloadCsv(snapshot);
  }, [snapshot]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handleNavigate = useCallback(() => {
    mobileTocRef.current?.removeAttribute("open");
  }, []);

  const topbar = (
    <header className="topbar no-print">
      <div className="topbar-inner">
        <a className="brand" href="#top" aria-label="每日雷达 Daily Radar，回到页面顶部 / back to top">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20">
              <rect x="2.5" y="2.5" width="19" height="19" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
              <path d="M7 15.5 10.4 10l3 3.2L17 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="17" cy="7" r="1.6" fill="currentColor" />
            </svg>
          </span>
          <span className="brand-name">每日雷达 / Daily Radar</span>
          <span className="brand-sep" aria-hidden="true">
            /
          </span>
          <span className="brand-sub">当前栏目 / Now: GitHub 热门 AI 项目 / Top AI Projects</span>
        </a>
        <div className={isStatic ? "topbar-actions is-static" : "topbar-actions"}>
          <span className="status-chip">
            <span className="status-dot" aria-hidden="true" />
            {isStatic && !autoUpdateEnabled ? "静态快照 / Static" : "每天 08:17 更新 / Daily 08:17"}
          </span>
          <button type="button" className="btn btn-ghost" onClick={handlePrint}>
            <PrintIcon />
            <Bi zh="打印" en="PDF" />
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleDownload} disabled={!snapshot}>
            <DownloadIcon />
            <Bi zh="下载" en="CSV" />
          </button>
          {isStatic ? null : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              aria-busy={refreshing}
            >
              <RefreshIcon spinning={refreshing} />
              {refreshing ? "抓取中… / Fetching…" : "立即更新 / Refresh"}
            </button>
          )}
        </div>
      </div>
    </header>
  );

  return (
    <div className="site" id="top">
      <a className="skip-link" href="#main-content">
        跳到主要内容 / Skip to main content
      </a>
      {topbar}

      <div className="notice-slot" aria-live="polite">
        {notice ? (
          <div className={`notice notice-${notice.kind}`} role="status">
            <span>{notice.text}</span>
            <button type="button" className="notice-close" onClick={() => setNotice(null)} aria-label="关闭提示 / Dismiss notice">
              ×
            </button>
          </div>
        ) : null}
      </div>

      {loading && !feed ? (
        <div className="report-container">
          <Hero snapshot={null} schedule={null} />
          <div className="state-panel" role="status" aria-live="polite">
            <span className="loader" aria-hidden="true" />
            <div>
              <h2>正在读取最新快照… / Loading latest snapshot…</h2>
              <p>从静态快照加载已保存的 GitHub 热门 AI 项目。/ Loading saved GitHub AI projects from the static snapshot.</p>
            </div>
          </div>
        </div>
      ) : loadError && !feed ? (
        <div className="report-container">
          <Hero snapshot={null} schedule={null} />
          <div className="state-panel state-error" role="alert">
            <div>
              <h2>数据服务暂时不可用 / Data service unavailable</h2>
              <p>{loadError}</p>
              <button type="button" className="btn btn-primary" onClick={() => void loadFeed()}>
                重新加载 / Reload
              </button>
            </div>
          </div>
        </div>
      ) : feed && !snapshot ? (
        <div className="report-container">
          <Hero snapshot={null} schedule={schedule} />
          <div className="state-panel" role="status">
            <div>
              <h2>还没有抓取快照 / No snapshot yet</h2>
              <p>
                还没有可用的快照数据。请在 Actions 页面手动触发一次工作流，或本地运行 <code>npm run update:snapshot</code>。
                <span className="en-copy" lang="en">
                  No snapshot is available yet. Trigger the workflow manually on the Actions page, or run <code>npm run update:snapshot</code> locally.
                </span>
              </p>
              <div className="state-actions">
                <button type="button" className="btn btn-primary" onClick={handleRefresh} disabled={refreshing} aria-busy={refreshing}>
                  <RefreshIcon spinning={refreshing} />
                  {refreshing ? "正在抓取 GitHub… / Fetching…" : "立即抓取 / Fetch now"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : feed && snapshot && schedule ? (
        <ReportView
          feed={feed}
          snapshot={snapshot}
          schedule={schedule}
          activeSection={activeSection}
          refreshing={refreshing}
          isStatic={isStatic}
          onRefresh={handleRefresh}
          onDownload={handleDownload}
          onPrint={handlePrint}
          onNavigate={handleNavigate}
          mobileTocRef={mobileTocRef}
        />
      ) : null}
    </div>
  );
}
