# KL Fairway · 吉隆坡高球志

专为 **The Tropika Bukit Jalil** 球友打造的个人与球友圈高尔夫门户网站：
- **全球高球每日速报**：PGA / LPGA / DP World Tour（欧巡赛）/ 球星动态 / 球具新品评测
- **大吉隆坡球场交互地图与攻略**：锚定住处 **The Tropika Bukit Jalil (`3.05343, 101.67813`)**，13 座吉隆坡球场（含 **Bukit Jalil**、**KLGCC**、**The Mines**、**Saujana**、**Kota Permai** 等）自动按离家距离由近及远排序
- **主场 18 洞逐洞攻略**：Bukit Jalil Golf & Country Resort 标准卡、破 90 策略与 150 颗球练习场方案
- **周六球友战绩榜 & 破 90 进化曲线**：支持浏览器内临时记分、一键生成 OpenClaw / Telegram 同步命令
- **18 洞四人组队高尔夫小游戏**：支持选择 **Bukit Jalil 主场 / KLGCC 旗舰西场 / The Mines**，内置 7 位球友按实力排行（`ADX > JHM > JMH > CSL > CLT > LMZ > LJ`），选择自己后随机抽签 4 人开球，完赛一键复制战报发球友群！
- **中国免梯直连设计**：零 Google Fonts、零 Google Maps、零境外卡顿 CDN；内置高德中文地图 + Esri 卫星航拍切换

---

## 1. 本地开发与预览

```bash
npm install
npm run dev
```

---

## 2. 免费上线 & 中国大陆不用 VPN 访问方案

本网站为纯静态构建（产物在 `dist/`，相对路径 `base: './'`），推荐以下两种 **0 成本 + 国内免梯直连** 的发布方式：

### 方案 A：GitHub Pages（最简单，100% 免费）
1. 在 GitHub 创建一个新仓库（例如 `kl-golf-hub`）。
2. 在本地项目目录推送代码：
   ```bash
   git init
   git branch -M main
   git add .
   git commit -m "feat: initial KL Fairway golf website"
   git remote add origin https://github.com/<你的用户名>/kl-golf-hub.git
   git push -u origin main
   ```
3. 打开 GitHub 仓库 → **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
4. 等待 1 分钟，你的网站就会上线到 `https://<你的用户名>.github.io/kl-golf-hub/`，中国大连和吉隆坡球友均可免费直接访问！

### 方案 B（进阶提速）：叠加腾讯云 EdgeOne Pages 免费版
如果你希望国内移动/联通/电信打开达到毫秒级秒开，可以直接登录 **EdgeOne Pages**（免费套餐），连接同一个 GitHub 仓库：
- 构建命令：`npm run build`
- 输出目录：`dist`
- 每次 `git push` 自动双端同步发布！

---

## 3. 每日自动更新配置（本地 Ollama + 云端双保险）

### 本地 MacBook Pro (M4 Pro + Ollama `qwen3.5:9b`) 中文 AI 精译日更
确保 Ollama 已启动，运行一次测试：
```bash
bash scripts/daily_sync.sh
```
想让 Mac 每天早上 **07:30** 自动用本地 `qwen3.5:9b` 翻译点评并推送到 GitHub：
```bash
cp scripts/com.klgolfhub.daily.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.klgolfhub.daily.plist
```

### 云端 GitHub Actions 兜底日更
仓库已内置 `.github/workflows/daily-news.yml`，每天早上 **06:45 MYT** 自动抓取全球高球 RSS 并更新页面（即使 Mac 合盖休眠也不漏更）。

---

## 4. 联动 OpenClaw + Telegram 记球友战绩

打完周六 18 洞，可以让 OpenClaw 直接在本地执行：
```bash
python3 scripts/log_round.py --course "Bukit Jalil" --front9 45 --back9 44 --pars 6 --birdies 1 --putts 32 --note "历史首次破90！" --push
```
或记录晚饭后 150 颗球练习场打卡：
```bash
python3 scripts/log_round.py --range-balls 150 --focus "7号铁与挖起杆" --feeling "甜点扎实" --push
```
