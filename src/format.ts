import type { Snapshot } from "./types";

const SHANGHAI = "Asia/Shanghai";

function partsOf(iso: string): Record<string, string> {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return {};
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  return parts;
}

export function formatDate(iso: string): string {
  const parts = partsOf(iso);
  return parts.year ? `${parts.year}-${parts.month}-${parts.day}` : "—";
}

export function formatTime(iso: string): string {
  const parts = partsOf(iso);
  return parts.hour ? `${parts.hour}:${parts.minute}` : "—";
}

export function formatDateTime(iso: string): string {
  const parts = partsOf(iso);
  return parts.year ? `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}` : "—";
}

export function formatShortDateTime(iso: string): string {
  const parts = partsOf(iso);
  return parts.month ? `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}` : "—";
}

export function formatNumber(value: number): string {
  return Number.isFinite(value) ? Math.round(value).toLocaleString("en-US") : "—";
}

export function formatWan(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(2)} 亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(2)} 万`;
  return formatNumber(value);
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value >= 1000) {
    const digits = value % 1000 === 0 ? 0 : 1;
    return `${(value / 1000).toFixed(digits)}k`;
  }
  return String(Math.round(value));
}

export function triggerLabel(trigger: string): string {
  if (trigger === "scheduled") return "定时任务 / Scheduled";
  if (trigger === "initial") return "首次抓取 / Initial";
  if (trigger === "manual") return "手动更新 / Manual";
  return trigger || "未知来源 / Unknown";
}

export function runStatusLabel(status: string): string {
  if (status === "succeeded") return "成功 / Succeeded";
  if (status === "failed") return "失败 / Failed";
  if (status === "running") return "进行中 / Running";
  return status;
}

export function capabilitySourceLabel(source: string): string {
  if (source === "readme") return "摘自 README 原文 / From README";
  if (source === "readme+description") return "摘自 README 与描述 / From README & description";
  return "摘自仓库描述 / From repo description";
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildSnapshotCsv(snapshot: Snapshot): string {
  const header = [
    "排名 Rank",
    "项目 Project",
    "GitHub 地址 URL",
    "主题 Topic",
    "定位 Positioning",
    "核心能力 Core capabilities",
    "主要语言 Language",
    "日增星 Daily gain",
    "周增星 Weekly gain",
    "自创建日均星标 Avg stars/day",
    "增星口径 Gain source",
    "累计星标 Stars",
    "复刻数 Forks",
    "周增速 Weekly growth (%)",
    "项目年龄 Age (days)",
    "热度分 Heat score",
    "Topics",
    "抓取时间 Fetched at (UTC)",
    "报告日期 Report date (Beijing)",
  ];
  const lines = [header.map(csvCell).join(",")];
  for (const project of snapshot.projects) {
    lines.push(
      [
        project.rank,
        project.fullName,
        project.url,
        project.category,
        project.positioning,
        project.capabilities.join(" | "),
        project.language || "",
        project.dailyGain ?? 0,
        project.weeklyGain,
        project.starsPerDay,
        project.gainSource || "",
        project.stars,
        project.forks,
        project.growthRate,
        project.ageDays ?? "",
        project.heatScore,
        project.topics.map((topic) => `#${topic}`).join(" "),
        snapshot.fetchedAt,
        snapshot.refreshDate,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function downloadCsv(snapshot: Snapshot): void {
  const csv = buildSnapshotCsv(snapshot);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ai-github-top5-${snapshot.refreshDate}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
