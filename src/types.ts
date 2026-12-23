export interface Schedule {
  time: string;
  timeZone: string;
  utcOffsetMinutes: number;
  label: string;
  nextRefreshAt: string;
}

export interface CommitWeek {
  weekStart: string;
  total: number;
}

export interface Project {
  rank: number;
  fullName: string;
  owner: string;
  name: string;
  url: string;
  description: string;
  positioning: string;
  category: string;
  categoryEn?: string;
  categoryKey: string;
  capabilities: string[];
  capabilitiesSource: string;
  language: string;
  stars: number;
  forks: number;
  dailyGain: number;
  weeklyGain: number;
  rankingGain?: number;
  gainSource?: string;
  starsPerDay: number;
  growthRate: number;
  ageDays: number | null;
  createdAt: string | null;
  heatScore: number;
  topics: string[];
  builtBy: string[];
  readmeUrl: string;
  sources?: string[];
  commitWeeks?: CommitWeek[];
}

export interface CategoryBar {
  category: string;
  categoryEn?: string;
  key: string;
  candidates: number;
  selected: number;
}

export interface CommitSeries {
  fullName: string;
  shortName: string;
  values: number[];
  color?: string;
}

export interface Snapshot {
  id: string;
  fetchedAt: string;
  refreshDate: string;
  trigger: string;
  poolSize: number;
  gainMode?: string;
  projects: Project[];
  charts: {
    categoryBars: CategoryBar[];
    commitTrend: {
      weeks: string[];
      series: CommitSeries[];
      partialLastWeek?: boolean;
      unit?: string;
    };
  };
  insights: Array<{ index: string; kind: string; tag: string; title: string; body: string; titleEn?: string; bodyEn?: string }>;
  stats: {
    gainMode?: string;
    totalGain?: number;
    topGain?: number;
    topRepo?: string;
    totalDailyGain?: number;
    topDailyGain?: number;
    themeCount?: number;
    totalWeeklyGain: number;
    totalStars: number;
    topWeeklyGain: number;
    topWeeklyGainRepo: string;
    avgAgeDays: number | null;
    topLanguage: string;
    topCategory: string;
    topCategoryEn?: string;
    fastestRiser: string;
    sourcesFetched: number;
    sourcesTotal: number;
  };
  meta: {
    methodVersion?: string;
    schedule?: Schedule;
    sources?: Array<{ label: string; url: string; count: number }>;
    failures?: Array<{ source: string; reason: string }>;
    candidateCount?: number;
    shortlistCount?: number;
    scoring?: {
      formula: string;
      weights: { primary?: number; weekly?: number; weeklyGain?: number; stars: number; forks: number };
    };
    notes?: string[];
  };
}

export interface HistoryItem {
  id: string;
  fetchedAt: string;
  refreshDate: string;
  trigger: string;
  poolSize: number;
  topRepo: string;
  totalGain?: number;
  gainMode?: string;
  totalWeeklyGain: number;
  totalStars: number;
}

export interface RunItem {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  trigger: string;
  projectCount: number;
  message: string;
}

export interface AutoUpdate {
  enabled: boolean;
  provider: "github-actions" | string;
  scheduleLabel: string;
  repoUrl?: string;
  actionsUrl?: string;
}

export interface FeedResponse {
  ok: true;
  mode?: "live" | "static";
  autoUpdate?: AutoUpdate;
  schedule: Schedule;
  snapshot: Snapshot | null;
  history: HistoryItem[];
  runs: RunItem[];
}

export interface RefreshResponse {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  retryAfterSeconds?: number;
  nextAllowedAt?: string;
  schedule?: Schedule;
  snapshot?: Snapshot;
  error?: string;
  message?: string;
}
