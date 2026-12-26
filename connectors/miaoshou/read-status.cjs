// 妙手连接器（只读）：汇总 runs/ 下已提交链接的发布记录与 TikTok 商品 ID
// 用法：node connectors/miaoshou/read-status.cjs <链接文件夹的上级目录，如 links>
const fs = require('node:fs');
const path = require('node:path');
const {readJson, saveJson, loadConfig, wait} = require('../../scripts/lib.cjs');
const {query} = require('./client.cjs');

async function main(root) {
  // config.json 可以放在 runs 目录或任一链接文件夹里
  let cfg;
  try { cfg = loadConfig(root); } catch {
    const sub = fs.readdirSync(root).map(n => path.join(root, n)).find(d => fs.existsSync(path.join(d, 'config.json')));
    if (!sub) throw new Error('找不到 config.json：放在链接文件夹或其上级目录');
    cfg = loadConfig(sub);
  }
  const targets = new Map(); // detailId -> {key, dir, shopId}
  for (const name of fs.readdirSync(root)) {
    const dir = path.join(root, name);
    const req = path.join(dir, 'publish_request.json');
    if (!fs.existsSync(req)) continue;
    const body = readJson(req);
    const ready = path.join(dir, 'listing_ready.json');
    const key = fs.existsSync(ready) ? readJson(ready).key : name;
    for (const id of body.detailIds) targets.set(String(id), {key, dir, shopId: Number(body.shopIds[0])});
  }
  if (!targets.size) { console.log('没有找到已提交的链接（publish_request.json）'); return; }

  // 妙手发布记录只支持按货源号筛选，店铺等条件会被忽略，所以从最新记录往前翻，按草稿 ID 匹配
  const rows = [];
  const maxPages = cfg.miaoshou?.statusScanPages ?? 30;
  for (let page = 1; page <= maxPages && targets.size; page++) {
    const r = await query('collect_box/tiktok/move_collect/search_move_collect_list', {pageNo: page, pageSize: 20, filter: {}});
    const list = r.data.moveCollectDetailList || [];
    for (const item of list) {
      const t = targets.get(String(item.collectBoxDetailId));
      if (!t || Number(item.shopId) !== t.shopId) continue;
      saveJson(path.join(t.dir, 'publish_status.json'), item);
      rows.push({key: t.key, tiktokProductId: item.platformItemId, status: item.status, reason: item.reason || ''});
      targets.delete(String(item.collectBoxDetailId));
    }
    if (list.length < 20 || r.data.total <= page * 20) break;
    await wait(cfg.requestIntervalMs ?? 1200);
  }
  const summary = {checkedAt: new Date().toISOString(), records: rows.sort((a, b) => a.key.localeCompare(b.key)), notFound: [...targets.values()].map(t => t.key)};
  saveJson(path.join(root, 'publish_summary.json'), summary);
  console.table(rows);
  if (summary.notFound.length) console.log('未找到发布记录：', summary.notFound.join(', '));
  console.log('提醒：这里只是妙手的发布记录。最终以 TikTok 店铺后台的在售状态、价格和规格为准。');
}

main(path.resolve(process.argv[2] || 'links')).catch(e => { console.error('❌ ' + e.message); process.exitCode = 1; });
