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
  { id: "summary", num: "01", label: "摘要与洞察", page: "p.01" },
  { id: "top5", num: "02", label: "今日 Top 5", page: "p.02" },
  { id: "themes", num: "03", label: "主题分布", page: "p.05" },
  { id: "activity", num: "04", label: "活跃趋势", page: "p.07" },
  { id: "methodology", num: "05", label: "研究方法", page: "p.09" },
  { id: "history", num: "06", label: "更新记录", page: "p.11" },
  { id: "sources", num: "07", label: "数据来源", page: "p.12" },
];

const SERIES_COLORS = ["#1a1d24", "#1f5a4a", "#b07a2a", "#5c7a99", "#8f4a3a"];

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
              <span className="toc-label">{item.label}</span>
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
  const updateLabel = autoUpdateEnabled
    ? `${schedule ? schedule.label : "每天 08:00（北京时间）"}由 GitHub Actions 自动更新`
    : isStatic
      ? "每日自动抓取待后端可用后启用"
      : `${schedule ? schedule.label : "每天 08:00（北京时间）"}自动抓取`;
  return (
    <section className="hero" aria-labelledby="report-title">
      <div className="hero-top">
        <p className="eyebrow">
          DAILY OPEN-SOURCE BRIEFING <span aria-hidden="true">·</span> {dateLabel} <span aria-hidden="true">·</span> {poolLabel}
        </p>
        <span className="source-badge">
          <span className="source-dot" aria-hidden="true" />
          {autoUpdateEnabled ? "公开数据 · 自动更新" : isStatic ? "公开数据 · 静态快照" : "公开数据 · 自动抓取"}
        </span>
      </div>
      <h1 id="report-title">
        <span className="nowrap">GitHub 上最热的</span> <span className="nowrap">5 个 AI 项目</span>{" "}
        <span className="hero-em nowrap">— 今天谁在加速。</span>
      </h1>
      <div className="hero-meta">
        <span>
          <strong>{isStatic && !autoUpdateEnabled ? "静态报告" : "自动采集"}</strong> 每日雷达
        </span>
        <span className="meta-sep" aria-hidden="true">·</span>
        <span>数据源 GitHub Trending 周榜</span>
        <span className="meta-sep" aria-hidden="true">·</span>
        <span>{snapshot ? `最近抓取 ${formatDateTime(snapshot.fetchedAt)}（北京时间）` : "尚无更新记录"}</span>
        <span className="meta-sep" aria-hidden="true">·</span>
        <span>{updateLabel}</span>
      </div>
    </section>
  );
}

function KpiStrip({ snapshot }: { snapshot: Snapshot }) {
  const { stats } = snapshot;
  return (
    <div className="kpi-strip" role="list" aria-label="本期关键指标">
      <div className="kpi-cell" role="listitem">
        <span className="kpi-label">TOP 周增星</span>
        <strong className="kpi-value">{formatNumber(stats.topWeeklyGain)}</strong>
        <span className="kpi-delta">
          <span aria-hidden="true">▲</span> {stats.topWeeklyGainRepo}
        </span>
      </div>
      <div className="kpi-cell" role="listitem">
        <span className="kpi-label">TOP 5 合计周增星</span>
        <strong className="kpi-value">{formatWan(stats.totalWeeklyGain)}</strong>
        <span className="kpi-delta">
          <span aria-hidden="true">▲</span> {snapshot.poolSize} 个 AI 候选
        </span>
      </div>
      <div className="kpi-cell" role="listitem">
        <span className="kpi-label">TOP 5 累计星标</span>
        <strong className="kpi-value">{formatWan(stats.totalStars)}</strong>
        <span className="kpi-delta kpi-delta-gold">
          <span aria-hidden="true">▲</span> {stats.topLanguage} 为主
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
            <span className={`tag tag-${project.categoryKey}`}>{project.category}</span>
            <span className="tag tag-ghost">{project.language || "未标注语言"}</span>
            <span className="heat-pill">
              热度 <strong>{project.heatScore}</strong>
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
        <span className="field-label">定位</span>
        <p className="project-positioning">{project.positioning}</p>
      </div>

      <div className="project-field">
        <div className="field-label-row">
          <span className="field-label">核心能力</span>
          <span className="field-note">{sourceNote}</span>
        </div>
        <ul className="capability-list">
          {project.capabilities.map((capability, index) => (
            <li key={`${project.fullName}-cap-${index}`}>
              <span className="cap-index mono" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>{capability}</span>
            </li>
          ))}
        </ul>
      </div>

      <dl className="project-metrics">
        <div>
          <dt>周增星</dt>
          <dd className="metric-accent">+{formatNumber(project.weeklyGain)}</dd>
        </div>
        <div>
          <dt>日均增星</dt>
          <dd>{formatNumber(project.starsPerDay)}</dd>
        </div>
        <div>
          <dt>累计星标</dt>
          <dd>{formatNumber(project.stars)}</dd>
        </div>
        <div>
          <dt>复刻</dt>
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
            {project.ageDays !== null ? `创建于约 ${formatNumber(project.ageDays)} 天前` : "创建时间未获取"} · 周增速{" "}
            {Math.min(project.growthRate, 999.9)}%
          </span>
          <a className="text-link" href={project.url} target="_blank" rel="noopener noreferrer">
            查看 GitHub 仓库 <ArrowUpRight />
            <span className="sr-only">（在新窗口打开）</span>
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
          <h3 className="chart-title">候选池主题分布：候选数 vs 入选数</h3>
          <p className="chart-unit">单位：个项目 · 统计范围：本期 {snapshot.poolSize} 个 AI 候选</p>
        </div>
        <div className="legend" aria-label="图例">
          <span className="legend-item">
            <span className="legend-swatch swatch-green" aria-hidden="true" /> 候选数
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-gold" aria-hidden="true" /> 入选 Top 5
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
              <span>{bar.category}</span>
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
        <summary>查看图表数据</summary>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">主题</th>
                <th scope="col">候选数</th>
                <th scope="col">入选 Top 5</th>
                <th scope="col">入选率</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((bar) => (
                <tr key={bar.key}>
                  <th scope="row">{bar.category}</th>
                  <td>{bar.candidates}</td>
                  <td>{bar.selected}</td>
                  <td>{bar.candidates ? `${Math.round((bar.selected / bar.candidates) * 100)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="chart-note">主题由本站按项目名称、描述中的关键词自动归类；未命中细分规则的项目计入“其他 AI 项目”。</p>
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
          <h3 className="chart-title">Top 5 项目近 12 周提交活跃度</h3>
          <p className="chart-unit">单位：次提交 / 周 · 时间范围：{weeks[0] || "—"} 至 {weeks[weeks.length - 1] || "—"}（北京时间所在周）</p>
        </div>
      </div>

      <div className="series-legend" aria-label="项目图例，可点击显示或隐藏">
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
        <p className="chart-empty">本期未能获取任何项目的提交活跃度数据，请稍后重试或查看下方数据表。</p>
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
              {visibleSeries.length === 0 ? "所有项目均已隐藏。点击上方图例重新显示折线。" : "正在绘制趋势图…"}
            </div>
          )}
        </div>
      )}

      {trend.partialLastWeek ? <p className="chart-note">最后一周（{weeks[weeks.length - 1]} 起）为进行中的自然周，提交次数可能尚未完整。</p> : null}

      <details className="data-details">
        <summary>查看图表数据表</summary>
        <div className="table-wrap">
          <table className="data-table data-table-trend">
            <thead>
              <tr>
                <th scope="col">周起始</th>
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
  const weights = snapshot.meta.scoring?.weights || { weeklyGain: 0.72, stars: 0.2, forks: 0.08 };
  return (
    <section id="methodology" className="report-section" aria-labelledby="methodology-title">
      <SectionKicker num="05">研究方法</SectionKicker>
      <h2 id="methodology-title" className="section-title">
        热度是怎么算出来的
      </h2>
      <p className="section-intro">
        本站不使用 GitHub 官方排名，也不做人工改写。每一步都是可复核的自动规则，抓取失败会如实记录，而不是补造项目。
      </p>

      <div className="method-grid">
        <div className="method-step">
          <span className="mono method-num">STEP 01</span>
          <h3>抓取周榜</h3>
          <p>读取 GitHub Trending 周榜综合页与 Python、TypeScript、Rust、Go、Jupyter Notebook、C++、Shell 语言页，合并去重。</p>
        </div>
        <div className="method-step">
          <span className="mono method-num">STEP 02</span>
          <h3>筛选 AI 项目</h3>
          <p>保留名称或描述含 AI 关键词的仓库；排除成人内容、教程、清单、面试题类仓库，并要求周增星大于 0、累计星标不少于 300。</p>
        </div>
        <div className="method-step">
          <span className="mono method-num">STEP 03</span>
          <h3>计算热度分</h3>
          <p>对候选池内的周增星、累计星标、复刻数分别做对数归一化，再按 {Math.round(weights.weeklyGain * 100)}% / {Math.round(weights.stars * 100)}% / {Math.round(weights.forks * 100)}% 加权合成 0–100 分。</p>
        </div>
        <div className="method-step">
          <span className="mono method-num">STEP 04</span>
          <h3>补齐定位与能力</h3>
          <p>读取仓库页面的创建时间、主题标签，再从 README 的功能 / 亮点章节提取核心能力；最后抓取近 12 周公开提交统计绘制趋势。</p>
        </div>
      </div>

      <div className="formula-box">
        <span className="field-label">热度分公式</span>
        <p className="formula-text">
          热度分 = 100 × ( 0.72 × 周增星归一化 + 0.20 × 累计星标归一化 + 0.08 × 复刻数归一化 )
        </p>
        <p className="formula-note">
          “周增速”另按 周增星 ÷（累计星标 − 周增星）计算，用来观察相对体量的增长弹性；它与热度分是两个不同指标。
        </p>
      </div>

      <div className="method-status">
        <p>
          <strong>本期抓取：</strong>
          {snapshot.stats.sourcesFetched}/{snapshot.stats.sourcesTotal} 个榜单源成功，筛出 {snapshot.poolSize} 个 AI 候选，取热度分前 5 名。
          {failures.length > 0 ? ` 有 ${failures.length} 项补充数据未取到：${failures.map((item) => item.source).join("、")}。` : " 所有补充数据均已取到。"}
        </p>
        {sources.length > 0 ? (
          <details className="data-details">
            <summary>查看本次抓取的数据源明细</summary>
            <ul className="source-detail-list">
              {sources.map((source) => (
                <li key={source.label}>
                  <span>{source.label}</span>
                  <span className="mono">{source.count} 条</span>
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
      <SectionKicker num="06">更新记录</SectionKicker>
      <h2 id="history-title" className="section-title">
        每日快照与抓取日志
      </h2>
      <p className="section-intro">
        每次成功抓取都会保存一份快照；历史快照会随每日更新累积。失败或跳过不会覆盖上一份有效快照。
      </p>

      <div className="history-grid">
        <div className="history-panel">
          <h3 className="sub-title">历史快照</h3>
          {history.length === 0 ? (
            <p className="muted-text">暂无历史快照。</p>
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
                      周增星合计 {formatNumber(item.totalWeeklyGain)} · 候选 {item.poolSize} 个
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="history-panel">
          <h3 className="sub-title">最近抓取任务</h3>
          {runs.length === 0 ? (
            <p className="muted-text">暂无抓取任务记录。</p>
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
                    <span>{run.message || (run.status === "running" ? "正在抓取 GitHub 数据…" : "—")}</span>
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
      <SectionKicker num="07">数据来源</SectionKicker>
      <h2 id="sources-title" className="section-title">
        来源、口径与边界
      </h2>
      <p className="section-intro">
        本页展示的是抓取时点的 GitHub 公开数据，不是预置演示数据，也不是 GitHub 官方榜单。下面的说明决定了你应该如何理解这些数字。
      </p>

      <div className="source-grid">
        <div className="source-card">
          <h3>公开数据源</h3>
          <ul className="link-list">
            <li>
              <a href="https://github.com/trending" target="_blank" rel="noopener noreferrer">
                GitHub Trending <ArrowUpRight />
                <span className="sr-only">（在新窗口打开）</span>
              </a>
              <span>周榜综合页与 7 个语言页，提供累计星标、复刻数与本周新增星标。</span>
            </li>
            <li>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer">
                GitHub 仓库页面与 README <ArrowUpRight />
                <span className="sr-only">（在新窗口打开）</span>
              </a>
              <span>提供创建时间、主题标签、仓库描述与功能说明；能力条目优先摘自 README。</span>
            </li>
            <li>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer">
                GitHub 仓库提交活跃度 <ArrowUpRight />
                <span className="sr-only">（在新窗口打开）</span>
              </a>
              <span>提供近 12 周公开提交次数，用于绘制活跃趋势；最后一周可能尚未结束。</span>
            </li>
          </ul>
        </div>
        <div className="source-card">
          <h3>使用边界</h3>
          <ul className="plain-list">
            <li>热度分与主题分类是本站自动规则，不代表 GitHub 官方立场，也不构成投资、采购或技术选型建议。</li>
            <li>周增星反映短期关注度，不等同于代码质量、安全性、许可证合规或长期维护能力。</li>
            <li>项目定位与核心能力摘自仓库 description / README，版权归各项目作者；英文原文未做翻译改写。</li>
            <li>数据为抓取时点快照，之后可能变化；如数据源失败，页面会显示失败记录或空状态，不会伪造项目。</li>
          </ul>
        </div>
      </div>

      <div className="schedule-note">
        <div>
          <span className="field-label">{autoUpdateEnabled ? "自动更新机制" : isStatic ? "更新状态" : "自动更新机制"}</span>
          {autoUpdateEnabled ? (
            <p>
              GitHub Actions 每天 08:00（北京时间，UTC 00:00）运行抓取脚本，更新 <code>public/data/feed.json</code> 并提交到仓库，随后重新构建并部署到 GitHub Pages；也可以在 Actions 页面手动触发。
              下次自动更新：<strong>{formatDateTime(schedule.nextRefreshAt)}</strong>（北京时间）。
              {autoUpdate?.repoUrl ? (
                <>
                  {" "}
                  <a href={autoUpdate.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-link">
                    查看仓库与提交记录 <ArrowUpRight />
                    <span className="sr-only">（在新窗口打开）</span>
                  </a>
                </>
              ) : null}
            </p>
          ) : isStatic ? (
            <p>
              当前站点以<strong>静态快照</strong>发布，展示最近一次构建时抓取的真实数据，不会自动变化。每日 08:00（北京时间）自动抓取需要数据库与函数后端，当前套餐仅支持静态站点，因此尚未启用；升级并启用后端后可恢复。
            </p>
          ) : (
            <p>
              Qoder 云端自动化每天 08:00（北京时间）调用本站刷新接口并核对返回的 5 个项目；站内“立即更新”按钮在 20 分钟冷却后可手动触发。
              下次自动更新：<strong>{formatDateTime(schedule.nextRefreshAt)}</strong>（北京时间）。
            </p>
          )}
        </div>
        <div>
          <span className="field-label">本期快照</span>
          <p>
            抓取时间 {formatDateTime(snapshot.fetchedAt)}（北京时间） · 触发方式 {triggerLabel(snapshot.trigger)} · 方法版本 v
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
          {autoUpdateEnabled ? "下次自动更新" : isStatic ? "静态快照" : "下次自动更新"}
        </span>
        <strong>{formatDateTime(isStatic && !autoUpdateEnabled ? snapshot.fetchedAt : schedule.nextRefreshAt)}</strong>
        <span className="muted-text">
          {autoUpdateEnabled
            ? "GitHub Actions · 每天 08:00（北京时间）"
            : isStatic
              ? "自动更新未启用，需数据库与函数后端"
              : schedule.label}
        </span>
      </div>
      {isStatic ? (
        <button type="button" className="btn btn-outline" onClick={onDownload}>
          <DownloadIcon />
          下载 CSV
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing}>
          <RefreshIcon spinning={refreshing} />
          {refreshing ? "抓取中…" : "立即更新"}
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
            本站由 GitHub Pages 托管，GitHub Actions 每天 08:00（北京时间）自动抓取 GitHub 数据、提交快照并重新部署。当前快照抓取于{" "}
            <strong>{formatDateTime(snapshot.fetchedAt)}（北京时间）</strong>。
            {autoUpdate?.actionsUrl ? (
              <a href={autoUpdate.actionsUrl} target="_blank" rel="noopener noreferrer" className="inline-link">
                查看 Actions 运行记录 <ArrowUpRight />
                <span className="sr-only">（在新窗口打开）</span>
              </a>
            ) : null}
          </p>
        </div>
      ) : isStatic ? (
        <div className="static-banner" role="note">
          <span className="static-badge mono">STATIC SNAPSHOT</span>
          <p>
            当前为静态快照模式：页面展示 <strong>{formatDateTime(snapshot.fetchedAt)}（北京时间）</strong> 抓取的真实 GitHub 数据，不会自动更新。
            每日 08:00 自动抓取需要数据库与函数后端，当前套餐仅支持静态站点，因此尚未启用。
          </p>
        </div>
      ) : null}

      <div className="mobile-only no-print">
        <details className="mobile-toc" ref={mobileTocRef}>
          <summary>
            <span className="mobile-toc-title">
              <span className="mono">目录</span> 本期报告章节
            </span>
            <span className="mobile-toc-meta">
              共 {TOC_ITEMS.length} 节 <ChevronDown />
            </span>
          </summary>
          <nav aria-label="移动端章节目录">
            <TocList active={activeSection} onNavigate={onNavigate} />
          </nav>
        </details>
        {mobileTools}
      </div>

      <div className="report-grid">
        <aside className="report-left" aria-label="执行摘要与洞察">
          <section id="summary" className="report-section summary-section" aria-labelledby="summary-title">
            <SectionKicker num="01">摘要与洞察</SectionKicker>
            <h2 id="summary-title" className="sr-only">
              执行摘要与洞察
            </h2>
            <p className="lede">
              <span className="dropcap" aria-hidden="true">
                截
              </span>
              至 {formatDate(snapshot.fetchedAt)}，我们从 GitHub Trending 周榜中筛出 {snapshot.poolSize} 个 AI 相关项目。本期 Top 5 合计本周新增{" "}
              {formatNumber(stats.totalWeeklyGain)} 星，{stats.topWeeklyGainRepo} 以 {formatNumber(stats.topWeeklyGain)} 星领跑；
              {stats.topCategory} 拿下 {topCategoryCount?.[1] ?? 0}/5 席。
            </p>

            <ol className="insight-list">
              {insights.map((insight) => (
                <li key={insight.index} className="insight-item">
                  <span className="mono insight-num">{insight.index}</span>
                  <div>
                    <h3>{insight.title}</h3>
                    <p>{insight.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="takeaways">
              <div className="takeaways-head">
                <h3>三点速读</h3>
                <span className="mono">QUICK READ</span>
              </div>
              <div className="takeaway-row">
                <span className="takeaway-tag tag-lead">领跑</span>
                <p>
                  <strong>{topProject?.fullName}</strong> 本周新增 {formatNumber(topProject?.weeklyGain ?? 0)} 星，累计星标{" "}
                  {formatNumber(topProject?.stars ?? 0)}，综合热度分 {topProject?.heatScore}。
                </p>
              </div>
              <div className="takeaway-row">
                <span className="takeaway-tag tag-watch">观察</span>
                <p>
                  <strong>{stats.topCategory}</strong> 在 {topCategoryPool} 个候选中占据 Top 5 的 {topCategoryCount?.[1] ?? 0} 席；候选最拥挤的主题是{" "}
                  {snapshot.charts.categoryBars[0]?.category || stats.topCategory}（{snapshot.charts.categoryBars[0]?.candidates || 0} 个）。
                </p>
              </div>
              <div className="takeaway-row">
                <span className="takeaway-tag tag-note">提示</span>
                <p>
                  <strong>热度不是质量分。</strong>周增星受传播与话题效应影响，采用前请结合 README、许可证与提交活跃度一起判断。
                </p>
              </div>
            </div>
          </section>
        </aside>

        <main id="main-content" className="report-center">
          <KpiStrip snapshot={snapshot} />

          <section id="top5" className="report-section" aria-labelledby="top5-title">
            <SectionKicker num="02">今日 Top 5</SectionKicker>
            <div className="section-head-row">
              <h2 id="top5-title" className="section-title">
                五个正在升温的 AI 项目
              </h2>
              <span className="section-meta mono">按热度分排序</span>
            </div>
            <p className="section-intro">
              每张卡片包含项目定位、核心能力与本周热度数据。定位取自仓库描述，核心能力优先摘自 README 的功能 / 亮点章节。
            </p>
            <div className="project-list">
              {snapshot.projects.map((project) => (
                <ProjectCard key={`${snapshot.id}-${project.fullName}`} project={project} />
              ))}
            </div>
          </section>

          <section id="themes" className="report-section" aria-labelledby="themes-title">
            <SectionKicker num="03">主题分布</SectionKicker>
            <h2 id="themes-title" className="section-title">
              哪个方向最拥挤？
            </h2>
            <p className="section-intro">
              把本期候选池按主题归类，再对照最终入选的 5 个项目，可以看到热度集中在哪些方向，以及哪些方向候选多但突围少。
            </p>
            <CategoryBarChart snapshot={snapshot} />
          </section>

          <section id="activity" className="report-section" aria-labelledby="activity-title">
            <SectionKicker num="04">活跃趋势</SectionKicker>
            <h2 id="activity-title" className="section-title">
              谁在持续写代码？
            </h2>
            <p className="section-intro">
              周增星说明“被看见”，提交活跃度说明“还在推进”。点击图例可以单独隐藏或显示某个项目的折线。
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

        <aside className="report-right no-print" aria-label="章节目录与快捷操作">
          <div className="side-sticky">
            <nav className="toc" aria-label="章节目录">
              <p className="side-heading mono">CONTENTS</p>
              <TocList active={activeSection} />
            </nav>

            <div className="side-card schedule-card">
              <p className="side-heading mono">{autoUpdateEnabled ? "AUTO UPDATE" : isStatic ? "STATIC SNAPSHOT" : "AUTO UPDATE"}</p>
              <p className="side-schedule-label">
                {autoUpdateEnabled ? "下次自动更新" : isStatic ? "最近抓取快照" : "下次自动更新"}
              </p>
              <p className="side-schedule-time">
                {formatDateTime(isStatic && !autoUpdateEnabled ? snapshot.fetchedAt : schedule.nextRefreshAt)}
              </p>
              <p className="side-schedule-tz">
                {autoUpdateEnabled
                  ? "北京时间 · GitHub Actions"
                  : isStatic
                    ? "北京时间 · 自动更新未启用"
                    : `北京时间 · ${schedule.label}`}
              </p>
              <p className="side-last">
                {autoUpdateEnabled
                  ? `由 GitHub Actions 定时抓取、提交快照并部署。最近抓取：${formatDateTime(snapshot.fetchedAt)}。`
                  : isStatic
                    ? "当前套餐仅支持静态站点；启用数据库与函数后端后可恢复每日 08:00 自动抓取。"
                    : `最近抓取：${formatDateTime(snapshot.fetchedAt)}（${triggerLabel(snapshot.trigger)}）`}
              </p>
              {autoUpdateEnabled && autoUpdate?.actionsUrl ? (
                <a className="side-link" href={autoUpdate.actionsUrl} target="_blank" rel="noopener noreferrer">
                  查看 Actions 运行记录 <ArrowUpRight />
                  <span className="sr-only">（在新窗口打开）</span>
                </a>
              ) : null}
              {isStatic ? null : (
                <button type="button" className="btn btn-primary btn-block" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing}>
                  <RefreshIcon spinning={refreshing} />
                  {refreshing ? "正在抓取 GitHub…" : "立即更新"}
                </button>
              )}
              <button type="button" className="btn btn-outline btn-block" onClick={onDownload}>
                <DownloadIcon />
                下载本期 CSV
              </button>
              <button type="button" className="btn btn-outline btn-block" onClick={onPrint}>
                <PrintIcon />
                打印 / 导出 PDF
              </button>
            </div>

            <div className="side-card side-note">
              <p className="side-heading mono">DATA NOTE</p>
              <p>
                热度分与主题分类为本站自动规则生成，不代表 GitHub 官方排名。项目定位与能力摘自公开仓库描述与 README，数据为抓取时点快照。
              </p>
            </div>
          </div>
        </aside>
      </div>

      <footer className="report-footer">
        <span>每日雷达 · Daily Radar · 当前栏目：GitHub 热门 AI 项目</span>
        <span className="footer-meta">
          {autoUpdate?.repoUrl ? (
            <a href={autoUpdate.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-link">
              GitHub 仓库 <ArrowUpRight />
              <span className="sr-only">（在新窗口打开）</span>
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
        <a className="brand" href="#top" aria-label="每日雷达，回到页面顶部">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20">
              <rect x="2.5" y="2.5" width="19" height="19" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
              <path d="M7 15.5 10.4 10l3 3.2L17 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="17" cy="7" r="1.6" fill="currentColor" />
            </svg>
          </span>
          <span className="brand-name">每日雷达</span>
          <span className="brand-sep" aria-hidden="true">
            /
          </span>
          <span className="brand-sub">Daily Radar · 当前：GitHub 热门 AI 项目</span>
        </a>
        <div className={isStatic ? "topbar-actions is-static" : "topbar-actions"}>
          <span className="status-chip">
            <span className="status-dot" aria-hidden="true" />
            {isStatic && !autoUpdateEnabled ? "静态快照" : "每天 08:00 更新"}
          </span>
          <button type="button" className="btn btn-ghost" onClick={handlePrint}>
            <PrintIcon />
            打印 / PDF
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleDownload} disabled={!snapshot}>
            <DownloadIcon />
            下载 CSV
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
              {refreshing ? "抓取中…" : "立即更新"}
            </button>
          )}
        </div>
      </div>
    </header>
  );

  return (
    <div className="site" id="top">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      {topbar}

      <div className="notice-slot" aria-live="polite">
        {notice ? (
          <div className={`notice notice-${notice.kind}`} role="status">
            <span>{notice.text}</span>
            <button type="button" className="notice-close" onClick={() => setNotice(null)} aria-label="关闭提示">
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
              <h2>正在读取最新快照…</h2>
              <p>从站点数据服务加载已保存的 GitHub 热门 AI 项目。</p>
            </div>
          </div>
        </div>
      ) : loadError && !feed ? (
        <div className="report-container">
          <Hero snapshot={null} schedule={null} />
          <div className="state-panel state-error" role="alert">
            <div>
              <h2>数据服务暂时不可用</h2>
              <p>{loadError}</p>
              <button type="button" className="btn btn-primary" onClick={() => void loadFeed()}>
                重新加载
              </button>
            </div>
          </div>
        </div>
      ) : feed && !snapshot ? (
        <div className="report-container">
          <Hero snapshot={null} schedule={schedule} />
          <div className="state-panel" role="status">
            <div>
              <h2>还没有抓取快照</h2>
              <p>
                数据库里还没有记录。点击“立即抓取”，从 GitHub Trending 周榜读取 5 个近期热度较高的 AI 项目；之后每天 08:00（北京时间）会自动更新。
              </p>
              <div className="state-actions">
                <button type="button" className="btn btn-primary" onClick={handleRefresh} disabled={refreshing} aria-busy={refreshing}>
                  <RefreshIcon spinning={refreshing} />
                  {refreshing ? "正在抓取 GitHub…" : "立即抓取"}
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
