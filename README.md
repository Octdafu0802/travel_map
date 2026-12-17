# Travel Map Studio · 有机旅行路线图工坊

一套用于快速制作「暗黑极简路网 + 发光有机平滑曲线 + 日/中/英复古柔角字体」风格旅行路线图的本地 Web 应用，内置 **v1（经典版）** 与 **v2（多交通 & 城市增强版）** 两个独立版本。

---

## 目录结构

```text
.
├── route-map-studio/            # v1 经典版（默认端口 5173）
├── route-map-studio-v2/         # v2 增强版（默认端口 5174）
├── 启动路线图工坊.command        # macOS 双击启动 v1
└── 启动路线图工坊v2.command      # macOS 双击启动 v2
```

## 版本说明

### v1 · `route-map-studio`
- **暗黑极简底图**：基于 MapLibre GL + 免费 OpenFreeMap 矢量瓦片（预留 Mapbox Token 入口），隐藏默认地名，保留精细路网与行政区划虚线。
- **有机平滑曲线引擎**：获取真实道路轨迹后经 Douglas-Peucker 抽稀 + 向心 Catmull-Rom 三次贝塞尔平滑，支持全局/单段平滑度调节、自由贝塞尔弧线及双击路线插入控制点。
- **层级与字体**：主要 / 次要目的地发光分层，支持拖拽摆放文字，内置三款同风格开源字体：**いろはマル (Irohamaru)**、**霞鹜文楷 (LXGW WenKai)**、**Fraunces Soft**，并支持导入本地字体。
- **导出**：画幅裁剪框（`1:1` / `4:5` / `3:4` / `16:9` / 自由），支持 `2x/3x/4x` 超清 PNG 直出与分层 SVG（可直接拖入 Figma / Illustrator 精修），支持 `.json` 工程保存与打开。

### v2 · `route-map-studio-v2`（在 v1 基础上新增）
- **多交通方式规划**：新增 **公共交通（Transitous MOTIS：地铁 / 巴士 / 电车）**、**纯铁路轨道（BRouter Rail）**、**城市步行（OSRM Foot）**，对香港、东京等高密度轨道/步行城市友好；底图新增「铁轨/地铁亮度」控制。
- **悬浮精准搜索 & 定位**：顶部实时联想搜索（`⌘K`），融合 Photon + Nominatim 并按当前视野位置优先排序，支持悬停十字准星预览、粘贴经纬度坐标、一键开启底图「参考地名」以及点击地图自动反向解析地名。
- **行程天数、真实里程与海报信息角标 (HUD)**：按实际路线轨迹自动计算总里程与每日里程，支持为站点/路段分配 `Day 1 ~ Day 10`、区分交通线型、按天数微调配色，并在画幅四角叠加可同步导出到 PNG & SVG 的海报信息角标与图例。
- **双示例模板**：内置「香港三日漫游」与「北陆六日路线」示例。

---

## 快速启动

需要本机安装 Node.js（推荐 v18+）。

### 启动 v1（经典版）
```bash
cd route-map-studio
npm install
npm run dev
# 访问 http://localhost:5173/
```

### 启动 v2（多交通增强版）
```bash
cd route-map-studio-v2
npm install
npm run dev
# 访问 http://localhost:5174/
```

> macOS 用户在完成 `npm install` 后，可直接双击根目录的 `启动路线图工坊.command` 或 `启动路线图工坊v2.command` 一键启动并自动打开浏览器，关闭弹出的终端窗口即可停止服务。
