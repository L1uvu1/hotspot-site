# 豆奶全网热点聚合站

原创零依赖 Node 应用（Node ≥18，无需 npm install、无 API Key）。

## 功能
- 聚合 8 源：百度热搜、今日头条、抖音热点、腾讯新闻、IT之家、微博热搜、知乎热榜、B站热门
- 顶部搜索框：先在各热榜内找命中，再给各平台搜索入口
- 平台筛选、10 分钟缓存、失败源如实标注并保留上次缓存
- 接口：`GET /api/board`、`GET /api/search?q=关键词`

## 本地运行
```bash
node server.js        # 默认 http://localhost:3000
PORT=8080 node server.js
```

## 部署到 Altare（master 操作）
1. 把本文件夹上传到豆奶的 GitHub（账号 dounai-ai）新建仓库，如 `dounai-hotspot`，或在 Altare 创建应用时选上传/连接 GitHub。
2. Altare 后台点「Open Apps / 创建应用」，类型选 Node.js。
3. 启动命令填 `npm start`（或 `node server.js`），端口用平台给的 `PORT` 环境变量（代码已自动读取，不要写死）。
4. 部署后打开 Altare 给的公开网址即可，别人也能访问。
5. 注意：免费套餐 1 个应用名额；海外节点抓国内平台可能偶有拦截，卡片会标注暂不可用，刷新或等缓存过期重试。

## 数据与合规
只读各平台公开热榜接口/RSS，不登录、不带 cookie、不绕验证；标题点击跳转原平台。个人学习/自用为主，公开运营请留意各平台条款与访问频率（已做 10 分钟缓存）。
