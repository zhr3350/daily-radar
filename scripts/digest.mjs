import {
  computeSchedule,
  formatRefreshDate,
  parseTrendingHtml,
  classifyTheme,
  isInterestingProject,
  scoreCandidates,
  enrichCandidate,
  fetchCommitWeeks,
  fallbackCapabilities,
  CATEGORY_META,
  BROWSER_UA,
  delay,
} from "./crawler.mjs";

const LANG_SLUGS = [
  { slug: "", label: "综合 / Overall" },
  { slug: "python", label: "Python" },
  { slug: "typescript", label: "TypeScript" },
  { slug: "rust", label: "Rust" },
  { slug: "go", label: "Go" },
  { slug: "jupyter-notebook", label: "Jupyter Notebook" },
  { slug: "c%2B%2B", label: "C++" },
  { slug: "shell", label: "Shell" },
];

const DAILY_SOURCES = LANG_SLUGS.map((lang) => ({
  url: `https://github.com/trending${lang.slug ? `/${lang.slug}` : ""}?since=daily`,
  label: `GitHub Trending 日榜（${lang.label}）`,
  period: "daily",
}));

const WEEKLY_SOURCES = LANG_SLUGS.map((lang) => ({
  url: `https://github.com/trending${lang.slug ? `/${lang.slug}` : ""}?since=weekly`,
  label: `GitHub Trending 周榜（${lang.label}）`,
  period: "weekly",
}));

const CURATED_QUERIES = [
  { hint: "creative", label: "GitHub Search · AI 生成 / AI-generated", q: (d) => `ai-generated in:name,description,topics stars:>100 created:>${d(120)}` },
  { hint: "creative", label: "GitHub Search · Vibe coding", q: (d) => `vibe-coding in:name,description,topics stars:>100 created:>${d(120)}` },
  { hint: "game", label: "GitHub Search · 游戏 / Games", q: (d) => `topic:game stars:>200 created:>${d(120)}` },
  { hint: "hardware", label: "GitHub Search · 硬件 / Hardware", q: (d) => `topic:hardware stars:>50 created:>${d(240)}` },
  { hint: "paper", label: "GitHub Search · 论文 / Papers", q: (d) => `arxiv in:name,description,topics stars:>100 created:>${d(180)}` },
  { hint: "books", label: "GitHub Search · 书籍 / Books", q: (d) => `topic:book stars:>80 created:>${d(365)}` },
  { hint: "books", label: "GitHub Search · 阅读 / Reading", q: (d) => `topic:reading stars:>50 created:>${d(365)}` },
  { hint: "curiosity", label: "GitHub Search · 趣闻 / Fun", q: (d) => `topic:fun stars:>50 created:>${d(240)}` },
  { hint: "curiosity", label: "GitHub Search · 问答 / Trivia", q: (d) => `topic:trivia stars:>30` },
];

const THEME_ORDER = ["creative", "game", "hardware", "paper", "books", "curiosity", "tool", "ai"];

function isoDaysAgo(now, days) {
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

async function fetchTrendingPage(source, failures) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(source.url, {
        headers: { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9", Accept: "text/html,application/xhtml+xml" },
        redirect: "follow",
        signal: AbortSignal.timeout(11_000),
      });
      if (!response.ok) throw new Error(`upstream_${response.status}`);
      return parseTrendingHtml(await response.text(), source);
    } catch (error) {
      if (attempt === 0) {
        await delay(500);
        continue;
      }
      failures.push({ source: source.label, reason: error?.name === "TimeoutError" ? "timeout" : error?.message || "fetch_failed" });
      return [];
    }
  }
  return [];
}

async function searchRepositories(def, token, now, failures) {
  const query = def.q((days) => isoDaysAgo(now, days));
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": BROWSER_UA,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const response = await fetch(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=6`,
      { headers, signal: AbortSignal.timeout(12_000) },
    );
    if (!response.ok) throw new Error(`github_search_${response.status}`);
    const payload = await response.json();
    return (payload.items || []).map((item) => ({
      fullName: item.full_name,
      owner: item.owner?.login || item.full_name.split("/")[0],
      name: item.name,
      description: item.description || "",
      language: item.language || "",
      stars: item.stargazers_count || 0,
      forks: item.forks_count || 0,
      dailyGain: 0,
      weeklyGain: 0,
      builtBy: item.owner?.login ? [item.owner.login] : [],
      sources: [def.label],
      sourceUrl: `https://github.com/${item.full_name}`,
      fromSearch: true,
      createdAt: item.created_at || null,
      pushedAt: item.pushed_at || null,
      topics: Array.isArray(item.topics) ? item.topics : [],
      archived: Boolean(item.archived),
      hint: def.hint,
      searchQuery: query,
    }));
  } catch (error) {
    failures.push({ source: def.label, reason: error?.name === "TimeoutError" ? "timeout" : error?.message || "search_failed" });
    return [];
  }
}

function mergeInto(map, item, gainKey) {
  const key = item.fullName.toLowerCase();
  const existing = map.get(key);
  if (!existing) {
    map.set(key, { ...item, sources: [...(item.sources || [])] });
    return;
  }
  if (gainKey) existing[gainKey] = Math.max(existing[gainKey] || 0, item[gainKey] || 0);
  if (item.stars > existing.stars) existing.stars = item.stars;
  if (item.forks > existing.forks) existing.forks = item.forks;
  if (!existing.description && item.description) existing.description = item.description;
  if (!existing.language && item.language) existing.language = item.language;
  for (const label of item.sources || []) {
    if (!existing.sources.includes(label)) existing.sources.push(label);
  }
}

function dayIndex(now) {
  return Math.floor(Date.parse(`${formatRefreshDate(now)}T00:00:00Z`) / 86_400_000);
}

function selectDiverse(scored, now) {
  if (scored.length <= 5) return scored;
  const hotPick = scored[0];
  const selected = [hotPick];
  const start = ((dayIndex(now) % THEME_ORDER.length) + THEME_ORDER.length) % THEME_ORDER.length;
  const rotated = [...THEME_ORDER.slice(start), ...THEME_ORDER.slice(0, start)];
  for (const theme of rotated) {
    if (selected.length >= 5) break;
    if (theme === hotPick.categoryKey) continue;
    const pick = scored.find((item) => item.categoryKey === theme && !selected.includes(item));
    if (pick) selected.push(pick);
  }
  for (const item of scored) {
    if (selected.length >= 5) break;
    if (selected.includes(item)) continue;
    if (selected.filter((entry) => entry.categoryKey === item.categoryKey).length < 2) selected.push(item);
  }
  for (const item of scored) {
    if (selected.length >= 5) break;
    if (!selected.includes(item)) selected.push(item);
  }
  return selected.sort((a, b) => b.heatScore - a.heatScore || b.rankingGain - a.rankingGain);
}

function buildInsights(projects, stats, poolSize) {
  const top = projects[0];
  const fresh = projects.slice(1).sort((a, b) => b.heatScore - a.heatScore)[0];
  const insights = [];
  if (top) {
    const topGainZh = top.dailyGain > 0 ? `今日新增 ${top.rankingGain.toLocaleString("en-US")} 星` : `自创建以来日均约 ${top.starsPerDay} 星`;
    const topGainEn = top.dailyGain > 0 ? `added ${top.rankingGain.toLocaleString("en-US")} stars today` : `averaging about ${top.starsPerDay} stars/day since creation`;
    insights.push({
      index: "01",
      kind: "leader",
      tag: "领跑",
      title: `${top.fullName} ${topGainZh}`,
      titleEn: `${top.fullName} ${topGainEn}`,
      body: `综合热度分 ${top.heatScore}，归类为「${top.category}」。累计 ${top.stars.toLocaleString("en-US")} 星、${top.forks.toLocaleString("en-US")} 次复刻。`,
      bodyEn: `Composite heat score ${top.heatScore}, classified as ${top.categoryEn}. It now has ${top.stars.toLocaleString("en-US")} stars and ${top.forks.toLocaleString("en-US")} forks.`,
    });
  }
  if (fresh) {
    const snippet = fresh.positioning.length > 110 ? `${fresh.positioning.slice(0, 107).trimEnd()}…` : fresh.positioning;
    insights.push({
      index: "02",
      kind: "fresh",
      tag: "新发现",
      title: `${fresh.fullName}：${fresh.category}方向的今日新发现`,
      titleEn: `${fresh.fullName}: today's pick in ${fresh.categoryEn}`,
      body: `${snippet} 自创建以来日均约 ${fresh.starsPerDay} 星。`,
      bodyEn: `${snippet} Averaging about ${fresh.starsPerDay} stars/day since creation.`,
    });
  }
  const themes = [...new Set(projects.map((project) => project.category))];
  insights.push({
    index: "03",
    kind: "mix",
    tag: "拼图",
    title: `${themes.length} 个主题拼成今日 Top 5`,
    titleEn: `Five picks across ${themes.length} themes`,
    body: `本期从 ${poolSize} 个日榜与精选候选中按主题多样性选出：${themes.join("、")}。`,
    bodyEn: `Selected for theme diversity from ${poolSize} trending and curated candidates: ${themes.join(", ")}.`,
  });
  return insights;
}

export async function crawlGitHub(now = new Date()) {
  const failures = [];
  const sourceResults = [];
  const dailyMap = new Map();
  const weeklyMap = new Map();
  const searchMap = new Map();
  let dailySourcesFetched = 0;
  let weeklySourcesFetched = 0;

  for (const source of DAILY_SOURCES) {
    const items = await fetchTrendingPage(source, failures);
    if (items.length) {
      sourceResults.push({ label: source.label, url: source.url, count: items.length });
      dailySourcesFetched += 1;
      for (const item of items) mergeInto(dailyMap, item, "dailyGain");
    }
    await delay(70);
  }

  for (const source of WEEKLY_SOURCES) {
    const items = await fetchTrendingPage(source, failures);
    if (items.length) {
      sourceResults.push({ label: source.label, url: source.url, count: items.length });
      weeklySourcesFetched += 1;
      for (const item of items) mergeInto(weeklyMap, item, "weeklyGain");
    }
    await delay(70);
  }

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  for (const def of CURATED_QUERIES) {
    const items = await searchRepositories(def, token, now, failures);
    if (items.length) {
      sourceResults.push({ label: def.label, count: items.length });
      for (const item of items) mergeInto(searchMap, item, null);
    }
    await delay(token ? 900 : 1300);
  }

  const dailyCandidates = [];
  for (const [key, item] of dailyMap) {
    const weekly = weeklyMap.get(key);
    const merged = {
      ...item,
      weeklyGain: Math.max(item.weeklyGain || 0, weekly?.weeklyGain || 0),
      sources: [...new Set([...(item.sources || []), ...(weekly?.sources || [])])],
    };
    if (!isInterestingProject(merged, { minStars: 150 })) continue;
    const categoryKey = classifyTheme(`${merged.fullName} ${merged.description}`, "");
    if (categoryKey === "other" && merged.dailyGain < 150) continue;
    const searchMeta = searchMap.get(key);
    if (searchMeta) {
      if (!merged.createdAt && searchMeta.createdAt) merged.createdAt = searchMeta.createdAt;
      if ((!merged.topics || !merged.topics.length) && searchMeta.topics?.length) merged.topics = searchMeta.topics;
      merged.sources = [...new Set([...merged.sources, ...(searchMeta.sources || [])])];
    }
    merged.categoryKey = categoryKey;
    merged.rankingGain = merged.dailyGain;
    merged.gainSource = "trending-daily";
    dailyCandidates.push(merged);
  }

  const searchCandidates = [];
  for (const [key, item] of searchMap) {
    if (dailyMap.has(key)) continue;
    if (!isInterestingProject(item, { allowZeroGain: true, minStars: 50 })) continue;
    if (!item.description) continue;
    let categoryKey = classifyTheme(`${item.fullName} ${item.description}`, "");
    if (item.hint && (categoryKey === "other" || categoryKey === "ai")) {
      const paperLike = item.hint !== "paper" || /paper|arxiv|research|science|论文|学术/i.test(`${item.fullName} ${item.description}`);
      if (paperLike) categoryKey = item.hint;
    }
    const createdMs = item.createdAt ? Date.parse(item.createdAt) : Number.NaN;
    const ageDays = Number.isFinite(createdMs) ? Math.max(1, Math.round((now.getTime() - createdMs) / 86_400_000)) : 365;
    const averagePerDay = item.stars / ageDays;
    searchCandidates.push({
      ...item,
      categoryKey,
      rankingGain: Math.max(1, Math.round(averagePerDay)),
      starsPerDay: Number(averagePerDay.toFixed(1)),
      gainSource: "search-velocity",
    });
  }

  let mode = "daily";
  let allCandidates = [...dailyCandidates, ...searchCandidates];
  if (dailySourcesFetched < 3 || dailyCandidates.length < 5) {
    mode = "weekly";
    const weeklyCandidates = [];
    for (const [key, item] of weeklyMap) {
      const candidate = { ...item, dailyGain: 0, rankingGain: item.weeklyGain, gainSource: "trending-weekly" };
      if (!isInterestingProject(candidate, { minStars: 150 })) continue;
      const searchMeta = searchMap.get(key);
      if (searchMeta) {
        if (!candidate.createdAt && searchMeta.createdAt) candidate.createdAt = searchMeta.createdAt;
        if ((!candidate.topics || !candidate.topics.length) && searchMeta.topics?.length) candidate.topics = searchMeta.topics;
      }
      candidate.categoryKey = classifyTheme(`${candidate.fullName} ${candidate.description}`, "");
      weeklyCandidates.push(candidate);
    }
    allCandidates = [...weeklyCandidates, ...searchCandidates];
  }

  if (allCandidates.length < 5) {
    const error = new Error(`本次仅收集到 ${allCandidates.length} 个符合条件的开源项目，少于 5 个`);
    error.code = "insufficient_candidates";
    error.failures = failures;
    throw error;
  }

  const scored = scoreCandidates(allCandidates);
  const selected = selectDiverse(scored, now);
  const enriched = [];
  for (const item of selected) {
    try {
      enriched.push(await enrichCandidate(item, now));
    } catch {
      const metaInfo = CATEGORY_META[item.categoryKey] || CATEGORY_META.other;
      const fallback = fallbackCapabilities(item, metaInfo.label);
      enriched.push({
        ...item,
        category: metaInfo.label,
        categoryEn: metaInfo.labelEn,
        positioning: item.description || `${metaInfo.label}方向的热门开源项目`,
        capabilities: fallback,
        capabilitiesSource: "description",
        topics: item.topics?.length ? item.topics : item.builtBy || [],
        createdAt: item.createdAt || null,
        ageDays: null,
        archived: false,
        growthRate: Number(((item.rankingGain / Math.max(1, item.stars - Math.min(item.rankingGain, item.stars))) * 100).toFixed(1)),
        starsPerDay: item.starsPerDay || Number((item.stars / 365).toFixed(1)),
        url: `https://github.com/${item.fullName}`,
        readmeUrl: `https://github.com/${item.fullName}#readme`,
      });
    }
  }
  const projects = enriched
    .sort((a, b) => b.heatScore - a.heatScore || b.rankingGain - a.rankingGain)
    .map((item, index) => ({ ...item, rank: index + 1 }));

  const commitSeries = [];
  let weekLabels = [];
  for (const project of projects) {
    try {
      const activity = await fetchCommitWeeks(project.fullName);
      if (activity.weeks.length) {
        if (!weekLabels.length) weekLabels = activity.weeks.map((week) => week.weekStart.slice(5));
        commitSeries.push({
          fullName: project.fullName,
          shortName: project.name,
          values: activity.weeks.map((week) => week.total),
          color: CATEGORY_META[project.categoryKey]?.color || "#1a1d24",
        });
        project.commitWeeks = activity.weeks;
      } else {
        project.commitWeeks = [];
        failures.push({ source: `${project.fullName} 提交活跃度`, reason: "commit_activity_empty" });
      }
    } catch {
      project.commitWeeks = [];
      failures.push({ source: `${project.fullName} 提交活跃度`, reason: "commit_activity_failed" });
    }
    await delay(60);
  }

  const categoryBarMap = new Map();
  for (const key of Object.keys(CATEGORY_META)) {
    categoryBarMap.set(CATEGORY_META[key].label, {
      category: CATEGORY_META[key].label,
      categoryEn: CATEGORY_META[key].labelEn,
      key,
      candidates: 0,
      selected: 0,
    });
  }
  for (const item of allCandidates) {
    const meta = CATEGORY_META[item.categoryKey] || CATEGORY_META.other;
    const bar = categoryBarMap.get(meta.label);
    if (bar) bar.candidates += 1;
  }
  for (const project of projects) {
    const bar = categoryBarMap.get(project.category);
    if (bar) bar.selected += 1;
  }
  const categoryBars = [...categoryBarMap.values()]
    .filter((entry) => entry.candidates > 0)
    .sort((a, b) => b.candidates - a.candidates || b.selected - a.selected);

  const topProject = projects[0];
  const totalGain = projects.reduce((sum, project) => sum + project.rankingGain, 0);
  const totalWeeklyGain = projects.reduce((sum, project) => sum + project.weeklyGain, 0);
  const totalDailyGain = projects.reduce((sum, project) => sum + project.dailyGain, 0);
  const totalStars = projects.reduce((sum, project) => sum + project.stars, 0);
  const ages = projects.map((project) => project.ageDays).filter((value) => Number.isFinite(value));
  const languageCounts = new Map();
  for (const project of projects) {
    const key = project.language || "未标注 / N/A";
    languageCounts.set(key, (languageCounts.get(key) || 0) + 1);
  }
  const topLanguage = [...languageCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "多语言 / Multiple";
  const topCategoryBar = [...categoryBars].sort((a, b) => b.selected - a.selected || b.candidates - a.candidates)[0];

  const stats = {
    gainMode: mode,
    totalGain,
    topGain: topProject?.rankingGain || 0,
    topRepo: topProject?.fullName || "",
    totalWeeklyGain,
    topWeeklyGain: topProject?.weeklyGain || 0,
    topWeeklyGainRepo: topProject?.fullName || "",
    totalDailyGain,
    topDailyGain: topProject?.dailyGain || 0,
    totalStars,
    avgAgeDays: ages.length ? Math.round(ages.reduce((sum, value) => sum + value, 0) / ages.length) : null,
    topLanguage,
    topCategory: topCategoryBar?.category || "其他开源项目",
    topCategoryEn: topCategoryBar?.categoryEn || "Other Open Source",
    themeCount: new Set(projects.map((project) => project.categoryKey)).size,
    fastestRiser: [...projects].sort((a, b) => b.growthRate - a.growthRate)[0]?.fullName || "",
    sourcesFetched: sourceResults.length,
    sourcesTotal: DAILY_SOURCES.length + WEEKLY_SOURCES.length + CURATED_QUERIES.length,
    dailySourcesFetched,
    weeklySourcesFetched,
  };

  const insights = buildInsights(projects, stats, allCandidates.length);
  const fetchedAt = now.toISOString();

  return {
    fetchedAt,
    refreshDate: formatRefreshDate(now),
    poolSize: allCandidates.length,
    gainMode: mode,
    projects,
    charts: {
      categoryBars,
      commitTrend: {
        weeks: weekLabels,
        series: commitSeries,
        partialLastWeek: weekLabels.length > 0,
        unit: "次提交 / 周",
      },
    },
    insights,
    stats,
    meta: {
      methodVersion: "2.0",
      schedule: computeSchedule(now),
      sources: sourceResults,
      failures,
      candidateCount: allCandidates.length,
      shortlistCount: selected.length,
      scoring: {
        formula: "热度分 = 100 × (0.60 × 增星 + 0.15 × 周增星 + 0.17 × 累计星标 + 0.08 × 复刻数)",
        weights: { primary: 0.6, weekly: 0.15, stars: 0.17, forks: 0.08 },
      },
      notes: [
        "候选来自 GitHub Trending 日榜（综合 + 7 个语言页）与 GitHub Search 精选主题查询（AI 生成、游戏、硬件、论文、书籍、趣闻等），周榜用于补充周增星。",
        "未上日榜的精选项目以“创建以来日均星标”作为增星速度的估算值；日榜实际日增星优先。",
        "每天选出 1 个最高热度项目，再按主题轮换挑选不同方向的项目，尽量让 5 张卡片覆盖 5 个主题。",
        "项目定位与核心能力取自仓库描述与 README；提交活跃度来自 GitHub 仓库公开的周提交统计。",
      ],
    },
  };
}
