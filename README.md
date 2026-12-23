# Daily Radar · 每日雷达

一个可持续扩展的每日数据简报站点：由 GitHub Actions 定时抓取公开数据、提交快照，再自动构建并部署到 GitHub Pages。

- 站点地址：https://zhr3350.github.io/daily-radar/
- 当前栏目：GitHub 每日热门 AI 项目 Top 5（中英对照 / bilingual）
- 自动更新：每天 08:17（北京时间，UTC 00:17；错开整点以降低调度延迟）
- 技术栈：React 19 + TypeScript + Vite，纯静态输出，无后端与数据库

## 当前栏目

站点采用**中英对照**排版：标题、摘要、洞察、图表、方法说明与操作标签均提供中英文；项目定位与核心能力保留仓库 / README 英文原文并加中文导读，避免机器翻译失真。

每期从 GitHub Trending 周榜（综合页 + 7 个语言页）筛选 AI 相关项目，按自定义热度分选出 Top 5，以报告式卡片展示：

- 项目定位（仓库描述）
- 核心能力（优先摘自 README 功能 / 亮点章节）
- 周增星、日均增星、累计星标、复刻数、热度分
- 近 12 周提交活跃度趋势
- 主题分布、更新记录、研究方法与数据来源

热度分是本站规则（周增星 72% + 累计星标 20% + 复刻数 8%，候选池内对数归一化），不代表 GitHub 官方排名，也不构成技术选型或投资建议。项目描述与 README 内容版权归原作者。

## 自动更新流程

`.github/workflows/deploy.yml` 在以下时机运行：

- `schedule`：每天 UTC 00:17（北京时间 08:17）主触发 + UTC 00:47（北京时间 08:47）备用触发；错开整点以减少调度延迟或丢弃。备用触发会先检查 `public/data/feed.json`，若当天已有快照则跳过抓取与提交。
- `workflow_dispatch`：在 Actions 页面手动触发
- `push` 到 `main`：仅构建并部署，不抓取

定时 / 手动触发时会依次执行：

1. `npm run update:snapshot`：抓取 GitHub 数据，更新 `public/data/feed.json`；若抓取失败则保留上一份快照并记录失败日志。
2. 仅当 `public/data/feed.json` 发生变化时，以 `chore: update daily digest YYYY-MM-DD` 提交一次。
3. `npm run build`：构建静态站点到 `dist/`。
4. 部署到 GitHub Pages。

> GitHub Actions 的 cron 在高峰期可能延迟几分钟到几十分钟。公共仓库连续 60 天无提交时，GitHub 会自动停用定时工作流；每日快照提交通常可以避免这种情况，如仍被停用，在 Actions 页面重新启用即可。

## 本地开发

要求 Node.js `^22.13.0 || >=24.0.0`。

```bash
npm ci
npm run dev          # 本地预览，读取 public/data/feed.json
npm run update:snapshot   # 手动抓取一次并更新快照
npm run build        # 生产构建到 dist/
npm run preview      # 预览构建结果
```

本地开发时如果 `public/data/feed.json` 不存在，页面会提示没有快照；先运行一次 `npm run update:snapshot` 即可。

## 目录结构

```text
.github/workflows/deploy.yml   # 每日抓取 + 提交 + 构建 + Pages 部署
public/data/feed.json          # 最新快照、历史快照与抓取日志（每日自动提交）
scripts/crawler.mjs            # GitHub Trending / README / 提交活跃度抓取与评分
scripts/update-snapshot.mjs    # 更新 public/data/feed.json 的入口脚本
src/App.tsx                    # 报告页面与交互
src/base.css / report.css / extras.css  # 版式、响应式与打印样式
src/api.ts / format.ts / types.ts       # 数据加载、格式化、CSV 导出
```

## 后续扩展

仓库名与站点品牌不绑定单一栏目。后续新增栏目时，可以：

- 在 `src/` 下增加新的栏目组件或路由；
- 在 `scripts/` 下增加新的抓取脚本，把数据写入 `public/data/<column>.json`；
- 在 workflow 中增加对应更新步骤，或在现有步骤中串联；
- 在首页增加栏目入口。

当前站点只有一个首页，品牌为「每日雷达 / Daily Radar」，页脚与顶部副标题标注当前栏目。

## 数据来源

- GitHub Trending：https://github.com/trending
- GitHub 仓库页面、README 与公开提交活跃度统计
- 站点不是 GitHub 官方产品，与 GitHub 无隶属或背书关系。
