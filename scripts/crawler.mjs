export const SCHEDULE = {
  time: "08:17",
  timeZone: "Asia/Shanghai",
  utcOffsetMinutes: 480,
  label: "每天 08:17（北京时间）",
};

export const CATEGORY_META = {
  coding: { label: "编程智能体", labelEn: "Coding Agents", color: "#1f5a4a" },
  agent: { label: "智能体与自动化", labelEn: "Agents & Automation", color: "#3d7a67" },
  infra: { label: "模型与推理基础设施", labelEn: "Model & Inference Infra", color: "#b07a2a" },
  security: { label: "AI 安全", labelEn: "AI Security", color: "#8f4a3a" },
  media: { label: "生成式媒体", labelEn: "Generative Media", color: "#6b7f99" },
  data: { label: "知识与数据", labelEn: "Knowledge & Data", color: "#5d6b58" },
  app: { label: "AI 应用与效率", labelEn: "AI Apps & Productivity", color: "#7a6a9a" },
  other: { label: "其他 AI 项目", labelEn: "Other AI Projects", color: "#6d7078" },
};

const TRENDING_SOURCES = [
  { url: "https://github.com/trending?since=weekly", label: "GitHub Trending 周榜（综合）" },
  { url: "https://github.com/trending/python?since=weekly", label: "GitHub Trending 周榜（Python）" },
  { url: "https://github.com/trending/typescript?since=weekly", label: "GitHub Trending 周榜（TypeScript）" },
  { url: "https://github.com/trending/rust?since=weekly", label: "GitHub Trending 周榜（Rust）" },
  { url: "https://github.com/trending/go?since=weekly", label: "GitHub Trending 周榜（Go）" },
  { url: "https://github.com/trending/jupyter-notebook?since=weekly", label: "GitHub Trending 周榜（Jupyter Notebook）" },
  { url: "https://github.com/trending/c%2B%2B?since=weekly", label: "GitHub Trending 周榜（C++）" },
  { url: "https://github.com/trending/shell?since=weekly", label: "GitHub Trending 周榜（Shell）" },
];

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OpenSourceRadar/1.0";

const STRONG_AI_RE =
  /\b(ai|artificial intelligence|llm|llms|large language|gpt|chatgpt|claude|codex|gemini|openai|anthropic|deepseek|qwen|llama|rag|mcp|model context protocol|diffusion|transformer|machine learning|deep learning|neural|inference|embedding|embeddings|multimodal|copilot|prompt|prompts|fine-tun\w*|vllm|ollama|localai|agentic|agents?|autonomous)\b|大模型|智能体|模型|知识库|对话|智能/i;

const WEAK_AI_RE = /\b(skill|skills|vector|sandbox|workflow|automation|memory|cursor|opencode|bot|bots)\b|自动化|工作流/i;

const EXCLUDE_RE =
  /hentai|porn|nsfw|adult content|18\+|erotic|xxx|\bawesome\b|tutorial|course|interview|roadmap|leetcode|cheatsheet|cheat sheet|curated list|best[- ]practice|handbook|papers? list|learning path|from scratch/i;

const CATEGORY_RULES = [
  {
    key: "security",
    re: /\b(security|pentest|penetration|red team|red-team|hacking|hacker|vulnerability|exploit|offensive|cyber)\b|安全|渗透|漏洞/i,
  },
  {
    key: "media",
    re: /\b(video editor|video|film|motion|image|audio|voice|music|3d|blender|animation|avatar|cinematic)\b|视频|图像|音频|语音|动画/i,
  },
  {
    key: "coding",
    re: /\b(coding agent|code review|pull request|claude code|codex|cursor|ide|vibe coding|agentic engineering|developer|dev tool|programming|codebase|opencode)\b|编程|代码|开发者/i,
  },
  {
    key: "infra",
    re: /\b(inference engine|inference|distributed file|training|serving|runtime|gpu|vector database|sandbox|model server|local-first ai engine|llm gateway|api gateway)\b|推理|训练|分布式|向量数据库/i,
  },
  {
    key: "data",
    re: /\b(trading|stock|market|knowledge|graph|search|analysis|analytics|observability|evaluation|eval|memory|ontology|research)\b|股票|知识|数据|分析|评估/i,
  },
  {
    key: "agent",
    re: /\b(agent|agents|agentic|workflow|automation|assistant|mcp|plugin|plugins|skills|harness|orchestrat|chatbot|bot)\b|智能体|工作流|自动化|插件/i,
  },
  {
    key: "app",
    re: /\b(notepad|notes|meeting|workspace|productivity|browser|editor|app|desktop|personal)\b|笔记|会议|效率|工作台|浏览器/i,
  },
];

const HTML_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
  "#x27": "'",
  "#x2F": "/",
  "#47": "/",
};

function decodeEntities(value) {
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    const key = entity.toLowerCase();
    if (HTML_ENTITIES[key] !== undefined) return HTML_ENTITIES[key];
    if (key.startsWith("#x")) {
      const code = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (key.startsWith("#")) {
      const code = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return match;
  });
}

function stripTags(html) {
  return decodeEntities(String(html).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function cleanInlineMarkdown(value) {
  return decodeEntities(
    String(value)
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
      .replace(/<https?:\/\/[^>]+>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/[*_~`]+/g, "")
      .replace(/\s+/g, " "),
  )
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .trim();
}

function toNumber(value) {
  const parsed = Number.parseInt(String(value ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseTrendingHtml(html, source) {
  const articles = String(html).match(/<article[\s\S]*?<\/article>/g) || [];
  const items = [];
  for (const raw of articles) {
    const article = raw.replace(/<svg[\s\S]*?<\/svg>/g, "");
    const repoMatch = article.match(/<h2[^>]*>[\s\S]*?href="\/([^"/]+\/[^"/]+)"/);
    if (!repoMatch) continue;
    const fullName = decodeEntities(repoMatch[1]).replace(/\/+$/, "");
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) continue;
    const descMatch = article.match(/<p class="col-9[^"]*">\s*([\s\S]*?)\s*<\/p>/);
    const description = descMatch ? stripTags(descMatch[1]) : "";
    const language = (article.match(/itemprop="programmingLanguage">([^<]+)/) || [])[1] || "";
    const stars = toNumber((article.match(/href="\/[^"]+\/stargazers"[^>]*>\s*([\d,]+)/) || [])[1]);
    const forks = toNumber((article.match(/href="\/[^"]+\/forks"[^>]*>\s*([\d,]+)/) || [])[1]);
    const gainMatch = article.match(/([\d,]+)\s*stars this (week|day)/);
    const weeklyGain = gainMatch && gainMatch[2] === "week" ? toNumber(gainMatch[1]) : 0;
    const builtBy = [...article.matchAll(/data-hovercard-type="user"[\s\S]*?href="\/([^"/]+)"/g)]
      .map((match) => match[1])
      .filter((value, index, list) => value && list.indexOf(value) === index)
      .slice(0, 6);
    items.push({
      fullName,
      owner: fullName.split("/")[0],
      name: fullName.split("/")[1],
      description,
      language,
      stars,
      forks,
      weeklyGain,
      builtBy,
      sources: [source.label],
      sourceUrl: source.url,
    });
  }
  return items;
}

function classifyCategory(text) {
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(text)) return rule.key;
  }
  return "other";
}

export function isAiProject(item) {
  const haystack = `${item.fullName} ${item.description}`;
  if (EXCLUDE_RE.test(haystack)) return false;
  if (!STRONG_AI_RE.test(haystack) && !WEAK_AI_RE.test(haystack)) return false;
  if (item.weeklyGain <= 0) return false;
  if (item.stars < 300) return false;
  return true;
}

export function formatRefreshDate(now = new Date()) {
  const shifted = new Date(now.getTime() + SCHEDULE.utcOffsetMinutes * 60_000);
  return shifted.toISOString().slice(0, 10);
}

export function computeSchedule(now = new Date()) {
  const offsetMs = SCHEDULE.utcOffsetMinutes * 60_000;
  const local = new Date(now.getTime() + offsetMs);
  const [hour, minute] = SCHEDULE.time.split(":").map(Number);
  const targetLocalMs = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
    hour,
    minute,
    0,
  );
  let nextUtcMs = targetLocalMs - offsetMs;
  if (nextUtcMs <= now.getTime()) nextUtcMs += 24 * 60 * 60 * 1000;
  return {
    ...SCHEDULE,
    nextRefreshAt: new Date(nextUtcMs).toISOString(),
  };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchText(url, options = {}) {
  const { timeoutMs = 12_000, headers = {}, retries = 1 } = options;
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": BROWSER_UA,
          "Accept-Language": "en-US,en;q=0.9",
          ...headers,
        },
        redirect: "follow",
        signal: controller.signal,
      });
      if (response.status === 429 || response.status >= 500) {
        const error = new Error(`upstream_${response.status}`);
        error.retryable = true;
        error.status = response.status;
        throw error;
      }
      if (!response.ok) {
        const error = new Error(`upstream_${response.status}`);
        error.status = response.status;
        throw error;
      }
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < retries && (error?.retryable || error?.name === "AbortError")) {
        await delay(900 * (attempt + 1));
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error("fetch_failed");
}

function extractRepoMeta(html) {
  const createdMatch = html.match(/"createdAt":"([^"]+)"/);
  const branchMatch = html.match(/"defaultBranch":"([^"]+)"/);
  const topicsMatch = html.match(/"topics":\[([\s\S]*?)\]/);
  let topics = [];
  if (topicsMatch) {
    topics = [...topicsMatch[1].matchAll(/"name":"([^"]+)"/g)]
      .map((match) => decodeEntities(match[1]))
      .filter((value, index, list) => value && list.indexOf(value) === index)
      .slice(0, 10);
  }
  const archived = /"isArchived":true/.test(html);
  return {
    createdAt: createdMatch ? createdMatch[1] : null,
    defaultBranch: branchMatch ? branchMatch[1] : "HEAD",
    topics,
    archived,
  };
}

export function extractCapabilities(markdown, fallback = []) {
  const text = String(markdown || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\r/g, "");
  if (!text.trim()) return { items: fallback, source: "description" };

  const featureRe =
    /(feature|capabilit|highlight|what (you|it) can do|what can .+ do|key (features|capabilities)|core (features|capabilities)|use cases|亮点|功能|特性|核心能力|能做什么)/i;
  const skipRe =
    /(install|quick ?start|getting started|usage|license|contribut|acknowledg|star history|table of contents|requirements|setup|troubleshoot|faq|benchmark|community|support|signed builds|developing|development|roadmap|migrat|documentation|docs|packages|catalog|stack|comparison|\bvs\b|why these|why .+ exist|安装|快速开始|贡献|许可证|目录|部署|常见问题)/i;

  const isNoise = (line) =>
    /shields\.io|badge|img\.shields|^\s*\[?!\[|^\s*<|^\s*\|/.test(line) ||
    /^https?:\/\//.test(line.trim());

  const dedupe = (items) => {
    const seen = new Set();
    const result = [];
    for (const raw of items) {
      let item = raw.replace(/\s+/g, " ").trim();
      if (item.length > 150) item = `${item.slice(0, 147).trimEnd()}…`;
      const key = item.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 60);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(item);
      if (result.length >= 4) break;
    }
    return result;
  };

  // Some READMEs put a feature table inside a collapsible "What can X do?" block.
  const htmlCaps = [];
  for (const details of text.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/gi)) {
    const block = details[1];
    const summary = cleanInlineMarkdown((block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i) || [])[1] || "");
    if (!featureRe.test(summary) && !/what can|capabilit|feature/i.test(summary)) continue;
    for (const row of block.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cell[1]);
      if (cells.length < 2) continue;
      const title = cleanInlineMarkdown(cells[0]);
      const desc = cleanInlineMarkdown(cells[1]);
      if (title.length < 2 || title.length > 60 || desc.length < 16) continue;
      htmlCaps.push(`${title}：${desc}`);
    }
    if (htmlCaps.length >= 2) break;
  }
  if (htmlCaps.length >= 2) return { items: dedupe(htmlCaps), source: "readme" };

  const lines = text.split("\n");
  const sections = [];
  let current = { heading: "", level: 0, lines: [], parents: [] };
  let inFence = false;
  const stack = [];
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      sections.push(current);
      const level = heading[1].length;
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      const parents = stack.map((entry) => entry.text);
      const headingText = cleanInlineMarkdown(heading[2]);
      current = { heading: headingText, level, lines: [], parents };
      stack.push({ level, text: headingText });
      continue;
    }
    current.lines.push(line);
  }
  sections.push(current);

  const bulletsFrom = (sourceLines) => {
    const found = [];
    for (const line of sourceLines) {
      if (isNoise(line)) continue;
      const bullet = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+)$/);
      if (!bullet) continue;
      const cleaned = cleanInlineMarkdown(bullet[1]);
      if (cleaned.length < 10 || cleaned.length > 200) continue;
      if (/^(see |read |check |visit |watch |join |follow |open )/i.test(cleaned)) continue;
      found.push(cleaned);
    }
    return found;
  };

  const boldParagraphsFrom = (sourceLines) => {
    const found = [];
    for (const line of sourceLines) {
      if (isNoise(line) || /^\s*>/.test(line)) continue;
      if (!/^\s*(?:\*\*|<strong>)/i.test(line)) continue;
      const cleaned = cleanInlineMarkdown(line);
      if (cleaned.length < 24) continue;
      const firstSentence = cleaned.split(/(?<=[.!?。！？])\s+/)[0] || cleaned;
      if (firstSentence.length >= 16) found.push(firstSentence);
    }
    return found;
  };

  const sentencesFrom = (sourceLines) => {
    const paragraphs = sourceLines
      .filter((line) => line.trim() && !isNoise(line) && !/^\s*#{1,6}\s/.test(line) && !/^\s*>/.test(line))
      .map((line) => cleanInlineMarkdown(line))
      .filter((line) => line.length >= 24);
    const joined = paragraphs.slice(0, 6).join(" ");
    return joined
      .split(/(?<=[.!?。！？])\s+/)
      .map((value) => value.trim())
      .filter((value) => value.length >= 16 && value.length <= 200);
  };

  const allowed = (section) =>
    !skipRe.test(section.heading) && !section.parents.some((parent) => skipRe.test(parent));

  let caps = [];
  const matches = (section, test) => test(section.heading) || section.parents.some(test);
  const tiers = [
    (heading) => featureRe.test(heading),
    (heading) => /^why\b/i.test(heading) && !/why these|exist/i.test(heading),
    (heading) => /(what is|overview|use cases|what you can make|four ways)/i.test(heading),
    (heading) => /(reference|skills|agents|commands)/i.test(heading),
  ];
  for (let tierIndex = 0; tierIndex < tiers.length && caps.length < 3; tierIndex += 1) {
    for (const section of sections) {
      if (!allowed(section) || !matches(section, tiers[tierIndex])) continue;
      const bullets = bulletsFrom(section.lines);
      const bold = boldParagraphsFrom(section.lines);
      if (tierIndex === 0) {
        caps.push(...(bullets.length ? bullets : bold.length ? bold : sentencesFrom(section.lines)));
      } else {
        caps.push(...(bullets.length ? bullets : bold));
      }
    }
  }
  if (caps.length < 3) {
    for (const section of sections) {
      if (allowed(section)) caps.push(...bulletsFrom(section.lines));
    }
  }
  if (caps.length < 2) {
    const intro = sections.find((section) => section.level <= 1 && section.lines.some((line) => line.trim()));
    if (intro) caps.push(...sentencesFrom(intro.lines));
  }
  caps = dedupe(caps);
  if (caps.length >= 2) return { items: caps, source: "readme" };
  return { items: dedupe([...caps, ...fallback]).slice(0, 3), source: caps.length ? "readme+description" : "description" };
}

function logNormalize(values) {
  const logs = values.map((value) => Math.log1p(Math.max(0, value)));
  const min = Math.min(...logs);
  const max = Math.max(...logs);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max - min < 1e-9) {
    return values.map(() => 0.5);
  }
  return logs.map((value) => (value - min) / (max - min));
}

export function scoreCandidates(candidates) {
  const gainNorm = logNormalize(candidates.map((item) => item.weeklyGain));
  const starNorm = logNormalize(candidates.map((item) => item.stars));
  const forkNorm = logNormalize(candidates.map((item) => item.forks));
  return candidates
    .map((item, index) => ({
      ...item,
      heatScore: Number(((0.72 * gainNorm[index] + 0.2 * starNorm[index] + 0.08 * forkNorm[index]) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.heatScore - a.heatScore || b.weeklyGain - a.weeklyGain);
}

function fallbackCapabilities(item, categoryLabel) {
  const sentences = String(item.description || "")
    .split(/(?<=[.!?。！？])\s+/)
    .map((value) => value.trim())
    .filter(Boolean);
  const caps = sentences.slice(0, 2);
  if (caps.length < 2) {
    caps.push(`以 ${item.language || "多种语言"} 实现，面向${categoryLabel}场景`);
  }
  return caps;
}

async function enrichCandidate(item) {
  const categoryKey = classifyCategory(`${item.fullName} ${item.description}`);
  const categoryLabel = CATEGORY_META[categoryKey].label;
  let meta = { createdAt: null, defaultBranch: "HEAD", topics: [], archived: false };
  let readme = "";
  let readmeError = "";
  try {
    const html = await fetchText(`https://github.com/${item.fullName}`, {
      timeoutMs: 10_000,
      headers: { Accept: "text/html,application/xhtml+xml" },
      retries: 0,
    });
    meta = extractRepoMeta(html);
  } catch (error) {
    readmeError = error?.message || "repo_page_failed";
  }

  const branches = [...new Set([meta.defaultBranch || "HEAD", "HEAD"])];
  for (const branch of branches) {
    for (const filename of ["README.md", "readme.md"]) {
      try {
        const raw = await fetchText(
          `https://raw.githubusercontent.com/${item.fullName}/${encodeURIComponent(branch)}/${filename}`,
          { timeoutMs: 8_000, headers: { Accept: "text/plain,*/*" }, retries: 0 },
        );
        readme = raw.slice(0, 180_000);
        if (readme) break;
      } catch {
        // try the next common README location
      }
    }
    if (readme) break;
  }

  const fallback = fallbackCapabilities(item, categoryLabel);
  const extracted = extractCapabilities(readme, fallback);
  const now = Date.now();
  const createdMs = meta.createdAt ? Date.parse(meta.createdAt) : Number.NaN;
  const ageDays = Number.isFinite(createdMs) ? Math.max(0, Math.round((now - createdMs) / 86_400_000)) : null;
  const baseStars = Math.max(1, item.stars - item.weeklyGain);
  const growthRate = Number(((item.weeklyGain / baseStars) * 100).toFixed(1));

  return {
    ...item,
    categoryKey,
    category: categoryLabel,
    categoryEn: CATEGORY_META[categoryKey].labelEn,
    positioning: item.description || `${categoryLabel}方向的近期热门开源项目`,
    capabilities: extracted.items,
    capabilitiesSource: extracted.source,
    topics: meta.topics.length ? meta.topics : item.builtBy.slice(0, 4),
    createdAt: meta.createdAt,
    ageDays,
    archived: meta.archived,
    growthRate,
    starsPerDay: Number((item.weeklyGain / 7).toFixed(1)),
    url: `https://github.com/${item.fullName}`,
    readmeUrl: `https://github.com/${item.fullName}#readme`,
    readmeError,
  };
}

async function fetchCommitWeeks(fullName, now = new Date()) {
  const text = await fetchText(`https://github.com/${fullName}/graphs/commit-activity-data`, {
    timeoutMs: 9_000,
    headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
    retries: 0,
  });
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error("commit_activity_invalid");
  const weeks = parsed
    .filter((entry) => entry && Number.isFinite(entry.week) && Number.isFinite(entry.total))
    .map((entry) => ({
      weekStart: new Date(entry.week * 1000).toISOString().slice(0, 10),
      total: Math.max(0, Math.round(entry.total)),
    }));
  return { weeks: weeks.slice(-12), partialLastWeek: weeks.length > 0 };
}

function buildInsights(projects, stats, candidates) {
  const top = projects[0];
  const riser = [...projects].sort((a, b) => b.growthRate - a.growthRate)[0];
  const categoryCounts = new Map();
  for (const project of projects) {
    categoryCounts.set(project.category, (categoryCounts.get(project.category) || 0) + 1);
  }
  const topCategoryEntry = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const activityLeader = projects
    .map((project) => ({
      name: project.fullName,
      total: (project.commitWeeks || []).slice(-4).reduce((sum, week) => sum + week.total, 0),
    }))
    .sort((a, b) => b.total - a.total)[0];

  const insights = [];
  if (top) {
    insights.push({
      index: "01",
      kind: "leader",
      tag: "领跑",
      title: `${top.fullName} 本周新增 ${top.weeklyGain.toLocaleString("en-US")} 星`,
      titleEn: `${top.fullName} added ${top.weeklyGain.toLocaleString("en-US")} stars this week`,
      body: `位列本期热度榜第一，综合热度分 ${top.heatScore}。定位为${top.category}，当前累计 ${top.stars.toLocaleString("en-US")} 星、${top.forks.toLocaleString("en-US")} 次复刻。`,
      bodyEn: `Ranked #1 by our composite heat score (${top.heatScore}) in ${top.categoryEn}. It now has ${top.stars.toLocaleString("en-US")} stars and ${top.forks.toLocaleString("en-US")} forks.`,
    });
  }
  if (riser) {
    insights.push({
      index: "02",
      kind: "riser",
      tag: "加速",
      title: `${riser.fullName} 周增速约 ${Math.min(riser.growthRate, 999.9)}%`,
      titleEn: `${riser.fullName} grew about ${Math.min(riser.growthRate, 999.9)}% week over week`,
      body: `以“周增星 ÷ 期初星标”衡量，它在 Top 5 中相对增速最快；本周新增 ${riser.weeklyGain.toLocaleString("en-US")} 星，约为期初存量的 ${Math.min(riser.growthRate, 999.9)}%。`,
      bodyEn: `Measured as weekly star gain ÷ starting stars, it is the fastest riser in the Top 5, adding ${riser.weeklyGain.toLocaleString("en-US")} stars this week — about ${Math.min(riser.growthRate, 999.9)}% of its starting base.`,
    });
  }
  if (topCategoryEntry) {
    const topCategoryEn = projects.find((project) => project.category === topCategoryEntry[0])?.categoryEn || "AI projects";
    insights.push({
      index: "03",
      kind: "signal",
      tag: "信号",
      title: `${topCategoryEntry[0]} 占据 Top 5 中的 ${topCategoryEntry[1]} 席`,
      titleEn: `${topCategoryEn} takes ${topCategoryEntry[1]} of the 5 spots`,
      body: `在本期抓取到的 ${candidates.length} 个 AI 候选中，${stats.topLanguage || "多语言"} 是 Top 5 出现最多的主要语言；${activityLeader ? `近 4 周提交最活跃的是 ${activityLeader.name}（${activityLeader.total.toLocaleString("en-US")} 次）` : "提交活跃度数据见下方趋势图"}。`,
      bodyEn: `Across ${candidates.length} AI candidates, ${stats.topLanguage || "multiple languages"} is the most common primary language in the Top 5; ${activityLeader ? `${activityLeader.name} was the most active in the last four weeks (${activityLeader.total.toLocaleString("en-US")} commits)` : "see the trend chart below for commit activity"}.`,
    });
  }
  return insights;
}

export async function crawlGitHub(now = new Date(), options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const failures = [];
  const sourceResults = [];
  const pool = new Map();

  for (const source of TRENDING_SOURCES) {
    try {
      const html = await fetchImpl(source.url, {
        headers: {
          "User-Agent": BROWSER_UA,
          "Accept-Language": "en-US,en;q=0.9",
          Accept: "text/html,application/xhtml+xml",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(12_000),
      }).then(async (response) => {
        if (!response.ok) throw new Error(`upstream_${response.status}`);
        return response.text();
      });
      const items = parseTrendingHtml(html, source);
      sourceResults.push({ label: source.label, url: source.url, count: items.length });
      for (const item of items) {
        if (!isAiProject(item)) continue;
        const key = item.fullName.toLowerCase();
        const existing = pool.get(key);
        if (!existing) {
          pool.set(key, item);
        } else {
          if (!existing.sources.includes(source.label)) existing.sources.push(source.label);
          if (item.weeklyGain > existing.weeklyGain) existing.weeklyGain = item.weeklyGain;
          if (item.stars > existing.stars) existing.stars = item.stars;
          if (item.forks > existing.forks) existing.forks = item.forks;
          if (!existing.description && item.description) existing.description = item.description;
          if (!existing.language && item.language) existing.language = item.language;
        }
      }
    } catch (error) {
      failures.push({ source: source.label, reason: error?.message || "fetch_failed" });
    }
    await delay(120);
  }

  if (sourceResults.length === 0) {
    const error = new Error("GitHub Trending 页面暂时不可用");
    error.code = "github_sources_unavailable";
    error.failures = failures;
    throw error;
  }

  let candidates = [...pool.values()];
  if (candidates.length < 5) {
    const error = new Error(`本次仅抓取到 ${candidates.length} 个符合条件的 AI 项目，少于 5 个`);
    error.code = "insufficient_candidates";
    error.failures = failures;
    throw error;
  }

  const scored = scoreCandidates(candidates);
  const shortlist = scored.slice(0, 5);
  const enriched = [];
  for (const item of shortlist) {
    try {
      enriched.push(await enrichCandidate(item));
    } catch {
      const categoryKey = classifyCategory(`${item.fullName} ${item.description}`);
      const categoryLabel = CATEGORY_META[categoryKey].label;
      enriched.push({
        ...item,
        categoryKey,
        category: categoryLabel,
        categoryEn: CATEGORY_META[categoryKey].labelEn,
        positioning: item.description || `${categoryLabel}方向的近期热门开源项目`,
        capabilities: fallbackCapabilities(item, categoryLabel),
        capabilitiesSource: "description",
        topics: item.builtBy.slice(0, 4),
        createdAt: null,
        ageDays: null,
        growthRate: Number(((item.weeklyGain / Math.max(1, item.stars - item.weeklyGain)) * 100).toFixed(1)),
        starsPerDay: Number((item.weeklyGain / 7).toFixed(1)),
        url: `https://github.com/${item.fullName}`,
        readmeUrl: `https://github.com/${item.fullName}#readme`,
      });
    }
  }

  const projects = enriched.map((item, index) => ({ ...item, rank: index + 1 }));

  const commitSeries = [];
  let weekLabels = [];
  for (const project of projects) {
    try {
      const activity = await fetchCommitWeeks(project.fullName, now);
      if (activity.weeks.length) {
        if (!weekLabels.length) {
          weekLabels = activity.weeks.map((week) => week.weekStart.slice(5));
        }
        const values = activity.weeks.map((week) => week.total);
        commitSeries.push({
          fullName: project.fullName,
          shortName: project.name,
          values,
          color: [CATEGORY_META[project.categoryKey]?.color || "#1a1d24", "#b07a2a", "#3d7a67", "#6b7f99", "#8f4a3a"][projects.indexOf(project) % 5],
        });
        project.commitWeeks = activity.weeks;
      } else {
        project.commitWeeks = [];
      }
    } catch {
      project.commitWeeks = [];
      failures.push({ source: `${project.fullName} 提交活跃度`, reason: "commit_activity_failed" });
    }
    await delay(80);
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
  for (const item of candidates) {
    const key = classifyCategory(`${item.fullName} ${item.description}`);
    categoryBarMap.get(CATEGORY_META[key].label).candidates += 1;
  }
  for (const project of projects) {
    categoryBarMap.get(project.category).selected += 1;
  }
  const categoryBars = [...categoryBarMap.values()]
    .filter((entry) => entry.candidates > 0)
    .sort((a, b) => b.candidates - a.candidates || b.selected - a.selected);

  const totalWeeklyGain = projects.reduce((sum, project) => sum + project.weeklyGain, 0);
  const totalStars = projects.reduce((sum, project) => sum + project.stars, 0);
  const ages = projects.map((project) => project.ageDays).filter((value) => Number.isFinite(value));
  const languageCounts = new Map();
  for (const project of projects) {
    const key = project.language || "未标注";
    languageCounts.set(key, (languageCounts.get(key) || 0) + 1);
  }
  const topLanguage = [...languageCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "多语言";
  const topCategoryBar = [...categoryBars].sort((a, b) => b.selected - a.selected || b.candidates - a.candidates)[0];
  const topCategory = topCategoryBar?.category || "AI 项目";
  const topCategoryEn = topCategoryBar?.categoryEn || "AI Projects";

  const stats = {
    totalWeeklyGain,
    totalStars,
    topWeeklyGain: projects[0]?.weeklyGain || 0,
    topWeeklyGainRepo: projects[0]?.fullName || "",
    avgAgeDays: ages.length ? Math.round(ages.reduce((sum, value) => sum + value, 0) / ages.length) : null,
    topLanguage,
    topCategory,
    topCategoryEn,
    fastestRiser: [...projects].sort((a, b) => b.growthRate - a.growthRate)[0]?.fullName || "",
    sourcesFetched: sourceResults.length,
    sourcesTotal: TRENDING_SOURCES.length,
  };

  const insights = buildInsights(projects, stats, candidates);
  const fetchedAt = now.toISOString();
  const partialLastWeek = weekLabels.length > 0;

  return {
    fetchedAt,
    refreshDate: formatRefreshDate(now),
    poolSize: candidates.length,
    projects,
    charts: {
      categoryBars,
      commitTrend: {
        weeks: weekLabels,
        series: commitSeries,
        partialLastWeek,
        unit: "次提交 / 周",
      },
    },
    insights,
    stats,
    meta: {
      methodVersion: "1.0",
      schedule: computeSchedule(now),
      sources: sourceResults,
      failures,
      candidateCount: candidates.length,
      shortlistCount: shortlist.length,
      scoring: {
        formula: "热度分 = 100 × (0.72 × 周增星对数归一化 + 0.20 × 累计星标对数归一化 + 0.08 × 复刻数对数归一化)",
        weights: { weeklyGain: 0.72, stars: 0.2, forks: 0.08 },
      },
      notes: [
        "候选来自 GitHub Trending 周榜（综合榜及 7 个语言榜），仅保留标题或描述含 AI 相关关键词的仓库。",
        "已排除成人内容、教程/清单/面试类仓库及周增星为 0 的项目。",
        "项目定位取自仓库描述，核心能力优先摘自 README 的功能/亮点章节；未做人工改写。",
        "提交活跃度来自 GitHub 仓库公开的周提交统计，最后一周可能尚未结束。",
      ],
    },
  };
}
