import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeSchedule, formatRefreshDate } from "./crawler.mjs";
import { crawlGitHub } from "./digest.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FEED_PATH = path.join(ROOT, "public", "data", "feed.json");
const REPO_URL = process.env.GITHUB_REPOSITORY
  ? `https://github.com/${process.env.GITHUB_REPOSITORY}`
  : "https://github.com/zhr3350/daily-radar";
const TRIGGER = process.env.UPDATE_TRIGGER === "schedule" ? "scheduled" : "manual";

const AUTO_UPDATE = {
  enabled: true,
  provider: "github-actions",
  scheduleLabel: "每天 08:17（北京时间）由 GitHub Actions 自动更新",
  repoUrl: REPO_URL,
  actionsUrl: `${REPO_URL}/actions/workflows/deploy.yml`,
};

async function readExisting() {
  try {
    return JSON.parse(await fs.readFile(FEED_PATH, "utf8"));
  } catch {
    return null;
  }
}

async function writeFeed(feed) {
  await fs.mkdir(path.dirname(FEED_PATH), { recursive: true });
  await fs.writeFile(FEED_PATH, `${JSON.stringify(feed, null, 2)}\n`, "utf8");
}

async function appendSummary(lines) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`, "utf8");
}

async function main() {
  const now = new Date();
  const existing = await readExisting();
  const history = Array.isArray(existing?.history) ? existing.history : [];
  const runs = Array.isArray(existing?.runs) ? existing.runs : [];
  const startedAt = now.toISOString();
  const today = formatRefreshDate(now);
  const force = ["1", "true"].includes(String(process.env.FORCE_UPDATE || "").toLowerCase());

  if (!force && existing?.snapshot?.refreshDate === today) {
    console.log(`Snapshot for ${today} already exists; skipping fetch (backup trigger guard).`);
    await appendSummary([
      "## Daily Radar snapshot",
      "",
      `- 今日快照已存在（${today}，北京时间），本次备用触发跳过抓取。`,
      `- 最新抓取时间：${existing.snapshot.fetchedAt}`,
    ]);
    return;
  }

  try {
    const snapshot = await crawlGitHub(now);
    const seriesCount = snapshot.charts?.commitTrend?.series?.length || 0;
    const degraded = snapshot.gainMode !== "daily" || seriesCount < 3;
    if (existing?.snapshot && degraded) {
      const error = new Error(
        `抓取质量不足（模式 ${snapshot.gainMode}，提交趋势 ${seriesCount} 条，来源 ${snapshot.stats.sourcesFetched}/${snapshot.stats.sourcesTotal}），已保留上一份快照`,
      );
      error.code = "degraded_crawl";
      throw error;
    }
    snapshot.id = crypto.randomUUID();
    snapshot.trigger = TRIGGER;

    const historyItem = {
      id: snapshot.id,
      fetchedAt: snapshot.fetchedAt,
      refreshDate: snapshot.refreshDate,
      trigger: TRIGGER,
      poolSize: snapshot.poolSize,
      topRepo: snapshot.stats.topRepo || snapshot.stats.topWeeklyGainRepo,
      totalGain: snapshot.stats.totalGain,
      gainMode: snapshot.stats.gainMode,
      totalWeeklyGain: snapshot.stats.totalWeeklyGain,
      totalStars: snapshot.stats.totalStars,
    };
    const runItem = {
      id: crypto.randomUUID(),
      startedAt,
      finishedAt: new Date().toISOString(),
      status: "succeeded",
      trigger: TRIGGER,
      projectCount: snapshot.projects.length,
      message: `已更新 ${snapshot.projects.length} 个项目`,
    };
    const dedupedHistory = [historyItem, ...history].filter(
      (item, index, list) => item.refreshDate && list.findIndex((entry) => entry.refreshDate === item.refreshDate) === index,
    );
    const feed = {
      ok: true,
      autoUpdate: AUTO_UPDATE,
      schedule: computeSchedule(new Date()),
      snapshot,
      history: dedupedHistory.slice(0, 14),
      runs: [runItem, ...runs.filter((item) => item.id !== runItem.id)].slice(0, 10),
    };
    await writeFeed(feed);

    const top = snapshot.projects[0];
    console.log(
      `Updated snapshot: pool=${snapshot.poolSize}, projects=${snapshot.projects.length}, top=${top?.fullName || "n/a"}, failures=${snapshot.meta.failures?.length || 0}`,
    );
    await appendSummary([
      "## Daily Radar snapshot",
      "",
      `- 日期：${formatRefreshDate(new Date())}（北京时间）`,
      `- 候选池：${snapshot.poolSize} 个开源项目（${snapshot.stats.themeCount} 个主题入选）`,
      `- Top 1：${top?.fullName || "—"}（${top?.category || ""}，热度分 ${top?.heatScore ?? 0}）`,
      `- 数据源成功：${snapshot.stats.sourcesFetched}/${snapshot.stats.sourcesTotal}`,
      `- 未取到的补充数据：${snapshot.meta.failures?.length || 0} 项`,
    ]);
  } catch (error) {
    const message =
      error?.code === "insufficient_candidates" || error?.code === "degraded_crawl"
        ? error.message
        : "GitHub 数据源暂时不可用，保留上一份快照";
    const failedRun = {
      id: crypto.randomUUID(),
      startedAt,
      finishedAt: new Date().toISOString(),
      status: "failed",
      trigger: TRIGGER,
      projectCount: 0,
      message,
    };
    const feed = {
      ok: true,
      autoUpdate: AUTO_UPDATE,
      schedule: computeSchedule(new Date()),
      snapshot: existing?.snapshot || null,
      history,
      runs: [failedRun, ...runs].slice(0, 10),
    };
    if (!feed.snapshot) {
      console.error(`Snapshot update failed and no previous snapshot exists: ${message}`);
      process.exitCode = 1;
      return;
    }
    await writeFeed(feed);
    console.warn(`Snapshot update failed, kept previous snapshot: ${message}`);
    await appendSummary(["## Daily Radar snapshot", "", `- 本次抓取失败：${message}`, "- 已保留上一份快照并继续构建部署。"]);
  }
}

await main();
