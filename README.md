# RouteMap Studio v2.1 · 有机旅行路线图工坊

一款用于快速制作「暗黑极简路网 + 发光有机平滑曲线 + 日/中/英复古柔角字体」风格旅行路线图的跨平台桌面 & Web 应用（支持 **macOS** 与 **Windows**）。

> **版本历史**：最初的经典版本已完整归档至 Git Tag [`v1.0`](../../tags)，当前主分支为 **v2.1**（整合多交通规划、精准联想搜索、行程天数与里程海报角标，并新增 Electron 原生桌面封装与跨平台启动脚本）。

---

## 核心特性

- **多交通方式规划（适配香港、东京等高密度轨道/步行城市）**
  - **公共交通 (`公交/地铁`)**：接入开源全球公交引擎 Transitous (MOTIS)，自动规划地铁（如港铁 `ISL` / `TWL`）、巴士（如城巴 `260`）并提取线路编号。
  - **铁路轨道 (`铁路`)**：接入 BRouter Rail，严格沿真实铁轨/机场快线/轻铁走线。
  - **城市步行 (`步行`)**：接入 OSRM 步行路由，适合步道与 Citywalk。
  - **自驾公路 (`公路`)** & **自由弧线 (`渡轮/弧线`)**，所有路由轨迹均经过向心 Catmull-Rom 三次贝塞尔平滑，支持自由拖动平滑度滑块及双击插入控制点。
- **悬浮精准搜索与落点**
  - 顶部实时联想搜索（`⌘K` / `Ctrl+K`），融合 Photon + Nominatim 并按当前视野位置优先排序；支持悬停十字准星预览、直接粘贴经纬度坐标、一键开关底图「参考地名」以及点击地图自动反查地名。
- **行程天数、真实里程与海报信息角标 (HUD)**
  - 按实际规划轨迹自动计算总里程与每日里程，支持站点/路段按天分组（`Day 1 ~ Day 10`）、区分交通线型、按天数微调配色，并在画幅四角叠加可同步导出到 PNG & SVG 的海报信息角标与图例。
- **内嵌三款同风格开源字体**
  - **いろはマル (Irohamaru)**（日文圆角明朝）· **霞鹜文楷 (LXGW WenKai)**（简繁中文书卷柔楷）· **Fraunces Soft**（英文柔角衬线），支持导入本地 `.ttf/.otf/.woff2` 字体。
- **所见即所得导出**
  - 支持 `1:1` / `4:5` / `3:4` / `16:9` / 自由画幅裁剪，一键导出 `2x/3x/4x` 超清 PNG 与可拖入 Figma / Illustrator 二次编辑的分层 SVG，工程支持 `.json` 保存与读取。

---

## 安装与使用（macOS & Windows）

### 方式一：直接下载桌面安装包（推荐，免装 Node.js）
前往本仓库右侧的 **[Releases](../../releases)** 页面下载对应平台的安装包：
- **macOS (Apple Silicon)**：`RouteMap-Studio-2.1.0-mac-arm64.dmg`（拖入「应用程序」即可使用；首次打开若提示未签名，在「系统设置 → 隐私与安全性」点击「仍要打开」或右键打开即可）
- **Windows (x64)**：`RouteMap-Studio-2.1.0-win-x64-Setup.exe`（安装版）或 `RouteMap-Studio-2.1.0-win-x64-Portable.exe`（绿色免安装版）

### 方式二：双击脚本以本地 Web 模式运行（需 Node.js v18+）
- **macOS**：双击根目录的 `启动路线图工坊.command`
- **Windows**：双击根目录的 `启动路线图工坊.bat`

首次运行会自动安装依赖并弹出浏览器访问 `http://localhost:5174/`，关闭弹出的命令行窗口即可停止服务。

### 方式三：自行从源码构建桌面端
```bash
cd route-map-studio
npm install

# 开发模式（浏览器预览）
npm run dev

# 桌面端预览（Electron）
npm run desktop

# 打包当前系统桌面安装包（输出至 route-map-studio/release/）
npm run dist:mac   # macOS (.dmg & .zip)
npm run dist:win   # Windows (.exe 安装版 & 绿色便携版)
```
