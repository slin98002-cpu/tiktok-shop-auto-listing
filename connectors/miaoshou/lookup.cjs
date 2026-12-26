// 妙手连接器（只读）：查你账号下的店铺 ID、仓库 ID，以及用过的类目 ID
// 用法：node connectors/miaoshou/lookup.cjs [--pages 10] [--shop 店铺ID]
// 说明：妙手没有公开的「店铺列表」接口，所以从最近的发布记录里找店铺和类目；
//       从没在妙手发布过商品的新店铺，用 --shop 直接指定店铺 ID 查仓库（店铺 ID 在妙手后台店铺管理里能看到）
const {query} = require('./client.cjs');
const {wait} = require('../../scripts/lib.cjs');

const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };

async function main() {
  const pages = Number(arg('--pages', 10));
  const extraShop = arg('--shop');
  const shops = new Map(), cats = new Map();
  if (extraShop) shops.set(String(extraShop), {name: '(手动指定)', site: ''});

  console.log(`正在读取最近 ${pages * 20} 条发布记录……`);
  for (let page = 1; page <= pages; page++) {
    const r = await query('collect_box/tiktok/move_collect/search_move_collect_list', {pageNo: page, pageSize: 20, filter: {}});
    const list = r.data?.moveCollectDetailList || [];
    for (const x of list) {
      if (!shops.has(String(x.shopId)) || shops.get(String(x.shopId)).name === '(手动指定)') shops.set(String(x.shopId), {name: x.shopName, site: x.site});
      const k = `${x.site}|${x.cid}`;
      const c = cats.get(k) || {site: x.site, cid: x.cid, path: x.breadcrumb, count: 0};
      c.count++; cats.set(k, c);
    }
    if (list.length < 20 || page * 20 >= (r.data?.total ?? 0)) break;
    await wait(1200);
  }
  if (!shops.size) { console.log('没有找到发布记录。请用 --shop 店铺ID 指定要查的店铺'); return; }

  console.log('\n【店铺与仓库】（把 shopId 和 warehouseId 填进 config.json 的 miaoshou 段）');
  const rows = [];
  for (const [shopId, s] of shops) {
    await wait(1200);
    try {
      const r = await query('collect_box/tiktok/collect_box/get_shop_warehouse_list', {shopIds: [Number(shopId)]});
      const row = r.data?.shopWarehouseList?.find(x => String(x.shopId) === shopId);
      const whs = row?.warehouseList || [];
      if (!whs.length) rows.push({shopId, 店铺: row?.shopName || s.name, 站点: row?.site || s.site, warehouseId: '(无仓库)', 仓库: ''});
      for (const w of whs) rows.push({shopId, 店铺: row.shopName, 站点: row.site, warehouseId: w.warehouseId, 仓库: w.warehouseName || ''});
    } catch (e) {
      rows.push({shopId, 店铺: s.name, 站点: s.site, warehouseId: '(查询失败)', 仓库: e.message});
    }
  }
  console.table(rows);

  console.log('\n【用过的类目】（categoryId 填进 listing_ready.json；新类目可在妙手或 TikTok 后台建品页面查看）');
  console.table([...cats.values()].sort((a, b) => b.count - a.count).map(c => ({站点: c.site, categoryId: c.cid, 类目路径: c.path, 用过次数: c.count})));
  console.log('提醒：仓库可能已停用，以 TikTok 后台为准；同一店铺有多个仓库时选实际发货的那个。');
}

main().catch(e => { console.error('❌ ' + e.message); process.exitCode = 1; });
