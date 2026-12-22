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
  if (trigger === "scheduled") return "定时任务";
  if (trigger === "initial") return "首次抓取";
  if (trigger === "manual") return "手动更新";
  return trigger || "未知来源";
}

export function runStatusLabel(status: string): string {
  if (status === "succeeded") return "成功";
  if (status === "failed") return "失败";
  if (status === "running") return "进行中";
  return status;
}

export function capabilitySourceLabel(source: string): string {
  if (source === "readme") return "摘自 README";
  if (source === "readme+description") return "摘自 README 与仓库描述";
  return "摘自仓库描述";
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildSnapshotCsv(snapshot: Snapshot): string {
  const header = [
    "排名",
    "项目",
    "GitHub 地址",
    "主题",
    "定位",
    "核心能力",
    "主要语言",
    "周增星",
    "日均增星",
    "累计星标",
    "复刻数",
    "周增速(%)",
    "项目年龄(天)",
    "热度分",
    "Topics",
    "抓取时间(UTC)",
    "报告日期(北京时间)",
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
        project.weeklyGain,
        project.starsPerDay,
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
