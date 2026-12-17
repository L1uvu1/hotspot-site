// 豆奶全网热点聚合站 · 原创零依赖 Node 服务
// 数据源均为各平台公开接口/RSS；微博/知乎/B站未登录常被拦，失败时如实标状态并给搜索入口。
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const CACHE_MS = 10 * 60 * 1000;
let cache = { at: 0, data: null };

async function getJSON(url, referer) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
async function getText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}
const item = (title, url, hot) => ({ title: String(title || '').trim(), url: url || '#', hot: hot ? String(hot) : '' });

const SOURCES = [
  { id: 'baidu', name: '百度热搜', color: '#306eff', search: q => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}`,
    async fetch() {
      const j = await getJSON('https://top.baidu.com/api/board?platform=wise&tab=realtime');
      const list = j?.data?.cards?.[0]?.content?.[0]?.content || [];
      return list.map(x => item(x.word, x.url, x.hotScore || x.hotTag));
    } },
  { id: 'toutiao', name: '今日头条', color: '#f04142', search: q => `https://so.toutiao.com/search?keyword=${encodeURIComponent(q)}`,
    async fetch() {
      const j = await getJSON('https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc');
      return (j.data || []).map(x => item(x.Title, x.Url, x.HotValue));
    } },
  { id: 'douyin', name: '抖音热点', color: '#161823', search: q => `https://www.douyin.com/search/${encodeURIComponent(q)}`,
    async fetch() {
      const j = await getJSON('https://www.douyin.com/aweme/v1/web/hot/search/list/?device_platform=webapp&aid=6383&channel=channel_pc_web&detail_list=1', 'https://www.douyin.com/');
      const list = j?.data?.word_list || j?.word_list || [];
      return list.map(x => item(x.word, `https://www.douyin.com/search/${encodeURIComponent(x.word)}`, x.hot_value));
    } },
  { id: 'qqnews', name: '腾讯新闻', color: '#2b7de9', search: q => `https://new.qq.com/search?query=${encodeURIComponent(q)}`,
    async fetch() {
      const j = await getJSON('https://r.inews.qq.com/gw/event/pc_hot_ranking_list?ids_hash=&offset=0&count=30');
      const list = j?.idlist?.[0]?.newslist || [];
      return list.slice(1).map(x => item(x.title, x.url || `https://new.qq.com/rain/a/${x.id}`, x.hotEvent?.hotScore));
    } },
  { id: 'ithome', name: 'IT之家', color: '#d22222', search: q => `https://www.ithome.com/search/?q=${encodeURIComponent(q)}`,
    async fetch() {
      const xml = await getText('https://www.ithome.com/rss/');
      const out = [];
      for (const m of xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>/g)) {
        out.push(item(m[1].replace(/<[^>]+>/g, ''), m[2].trim()));
        if (out.length >= 30) break;
      }
      return out;
    } },
  { id: 'weibo', name: '微博热搜', color: '#e6162d', search: q => `https://s.weibo.com/weibo?q=${encodeURIComponent(q)}`,
    async fetch() {
      const j = await getJSON('https://weibo.com/ajax/side/hotSearch', 'https://weibo.com/');
      const list = j?.data?.realtime || [];
      return list.map(x => item(x.word, `https://s.weibo.com/weibo?q=${encodeURIComponent('#' + x.word + '#')}`, x.num));
    } },
  { id: 'zhihu', name: '知乎热榜', color: '#0066ff', search: q => `https://www.zhihu.com/search?q=${encodeURIComponent(q)}`,
    async fetch() {
      const j = await getJSON('https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=30', 'https://www.zhihu.com/hot');
      return (j.data || []).map(x => item(x.target?.title, `https://www.zhihu.com/question/${x.target?.id}`, x.detail_text));
    } },
  { id: 'bilibili', name: 'B站热门', color: '#fb7299', search: q => `https://search.bilibili.com/all?keyword=${encodeURIComponent(q)}`,
    async fetch() {
      const j = await getJSON('https://api.bilibili.com/x/web-interface/popular?ps=30&pn=1', 'https://www.bilibili.com/');
      if (j.code !== 0) throw new Error('code ' + j.code);
      return (j.data?.list || []).map(x => item(x.title, `https://www.bilibili.com/video/${x.bvid}`, x.stat?.view));
    } },
];

async function board(force) {
  if (!force && cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;
  const sources = await Promise.all(SOURCES.map(async s => {
    try {
      const items = (await s.fetch()).filter(x => x.title).slice(0, 30);
      if (!items.length) throw new Error('空榜单');
      return { id: s.id, name: s.name, color: s.color, ok: true, items };
    } catch (e) {
      const old = cache.data?.sources?.find(x => x.id === s.id);
      return { id: s.id, name: s.name, color: s.color, ok: false, error: String(e.message || e), items: old?.items || [], stale: !!old?.items?.length };
    }
  }));
  cache = { at: Date.now(), data: { updatedAt: new Date().toISOString(), sources } };
  return cache.data;
}

// 搜索打分：大小写不敏感、多词拆分、中文二字片段重叠，避免「热榜里没原词就搜不到」
function scoreTitle(title, q) {
  const t = title.toLowerCase(), s = q.toLowerCase();
  if (t.includes(s)) return 100;
  let score = 0;
  for (const w of s.split(/[\s,，、]+/).filter(Boolean)) if (t.includes(w)) score += 40;
  const grams = new Set();
  for (let i = 0; i < s.length - 1; i++) grams.add(s.slice(i, i + 2));
  for (const g of grams) if (t.includes(g)) score += 12;
  for (const c of new Set(s.replace(/\s/g, ''))) if (t.includes(c)) score += 2;
  return score;
}
// B站公开搜索接口：给真实搜索结果，不只匹配热榜；失败静默降级
async function biliSearch(q) {
  try {
    const j = await getJSON(`https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(q)}&page=1`, 'https://search.bilibili.com/');
    if (j.code !== 0) return [];
    return (j.data?.result || []).slice(0, 10).map(x => ({
      source: 'B站搜索', title: String(x.title || '').replace(/<[^>]+>/g, ''),
      url: x.arcurl || `https://www.bilibili.com/video/${x.bvid}`, hot: x.author || ''
    })).filter(x => x.title);
  } catch { return []; }
}

const indexHtml = () => fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/board') {
      const data = await board(u.searchParams.get('refresh') === '1');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(data));
    }
    if (u.pathname === '/api/search') {
      const q = (u.searchParams.get('q') || '').trim();
      const links = SOURCES.map(s => ({ name: s.name, url: s.search(q) }));
      if (!q) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ q, hits: [], related: [], web: [], links }));
      }
      // 不等热榜全量刷新：有缓存用缓存，没有最多等 3 秒，超时先返回搜索结果+入口
      const boardP = board(false).catch(() => cache.data);
      const data = cache.data || await Promise.race([boardP, new Promise(r => setTimeout(() => r(null), 3000))]);
      const scored = [];
      for (const s of (data?.sources || [])) s.items.forEach((x, i) => {
        const sc = scoreTitle(x.title, q);
        if (sc >= 24) scored.push({ source: s.name, rank: i + 1, score: sc, ...x });
      });
      scored.sort((a, b) => b.score - a.score || a.rank - b.rank);
      const hits = scored.filter(x => x.score >= 40).slice(0, 30);
      const related = scored.filter(x => x.score < 40).slice(0, 10);
      const web = await biliSearch(q);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ q, hits, related, web, links }));
    }
    if (u.pathname === '/' || u.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(indexHtml());
    }
    res.writeHead(404); res.end('404');
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(e.message || e) }));
  }
}).listen(PORT, () => console.log('hotspot site on :' + PORT));
