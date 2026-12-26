// 妙手连接器：单条链接 建公共采集箱 → 认领 TikTok → 认领到店 → 保存店铺草稿 → 回读核对 → 提交发布
// 用法：node connectors/miaoshou/listing-run.cjs <listing_ready.json> [--dry-run] [--allow-same-title]
// 请求和回执都保存在 listing_ready.json 同目录；可以安全重跑（已完成的步骤会跳过）
const fs = require('node:fs');
const path = require('node:path');
const {readJson, saveJson, assert, loadConfig, makeStep, wait} = require('../../scripts/lib.cjs');
const {check} = require('../../scripts/check-listing.cjs');
const {query} = require('./client.cjs');

const TT = 'collect_box/tiktok/collect_box/';
const COMMON = 'common_collect_box/common_collect_box/';
const RELEASE_LOOKUP = 'collect_box/tiktok/move_collect/search_move_collect_list';

const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const round2 = n => Math.round(n * 100) / 100;

async function run(file, {dryRun = false, allowSameTitle = false} = {}) {
  const dir = path.dirname(path.resolve(file));
  const listing = readJson(file);
  const cfg = loadConfig(dir);
  const ms = cfg.miaoshou || {};
  const shopId = Number(listing.shopId ?? ms.shopId);
  const warehouseId = String(listing.warehouseId ?? ms.warehouseId ?? '');
  const site = listing.site ?? cfg.site ?? 'US';
  const toCny = Number(ms.toCnyRate);
  const gap = cfg.requestIntervalMs ?? 1200;
  const cid = String(listing.categoryId);
  assert(shopId && warehouseId, 'config.miaoshou 缺少 shopId / warehouseId');
  assert(toCny > 0, 'config.miaoshou.toCnyRate 未填写（站点币种 → 人民币汇率，用于妙手货源价）');

  // 0. 本地校验
  const {errors, warnings} = check(listing, cfg);
  warnings.forEach(w => console.log('⚠️  ' + w));
  assert(!errors.length, '本地校验未通过：\n' + errors.join('\n'));
  const props = listing.variantProps;
  assert(props.length === 2, '妙手连接器当前只支持 2 个规格维度（如 Color + Size）。单规格支持在计划中');
  const [p1, p2] = props;

  const pkgDefault = cfg.defaults?.package || {};
  const pkg = {
    weight: listing.package?.weightKg ?? Math.max(...listing.skus.map(s => s.weightKg)),
    packageLength: listing.package?.lengthCm ?? pkgDefault.length,
    packageWidth: listing.package?.widthCm ?? pkgDefault.width,
    packageHeight: listing.package?.heightCm ?? pkgDefault.height,
  };
  assert(pkg.packageLength && pkg.packageWidth && pkg.packageHeight, '缺少包裹尺寸（listing.package 或 config.defaults.package）');
  const sizeChart = listing.sizeChartIndex != null ? listing.gallery[listing.sizeChartIndex] : undefined;
  const cny = s => round2(s.originPriceCny ?? s.price * toCny);

  // 1. 店铺/仓库与类目必填属性
  const wh = await query(ms.warehouseCheckEndpoint || TT + 'get_shop_warehouse_list', {shopIds: [shopId]});
  const whRow = wh.data?.shopWarehouseList?.find(r => Number(r.shopId) === shopId);
  assert(whRow, `妙手里找不到店铺 ${shopId}，先运行 lookup.cjs 核对店铺 ID`);
  assert(whRow.warehouseList.some(w => String(w.warehouseId) === warehouseId), `店铺「${whRow.shopName}」下没有仓库 ${warehouseId}，先运行 lookup.cjs 核对`);
  if (whRow.site && whRow.site !== site) console.log(`⚠️  店铺站点是 ${whRow.site}，配置里写的是 ${site}，请确认`);
  saveJson(path.join(dir, 'warehouse_check.json'), whRow);
  await wait(gap);
  const meta = await query(TT + 'get_category_metadata', {cid: Number(cid), shopIds: [shopId]});
  saveJson(path.join(dir, 'category_metadata.json'), meta);
  const attrs = meta.data?.categoryMetadata?.categoryProductAttrList ?? [];
  const mandatory = attrs.filter(a => a.isMandatory || (a.requiredRegions || []).includes(site));
  if (mandatory.length) assert(listing.productAttributes, `该类目有 ${mandatory.length} 个必填属性，listing 缺少 productAttributes：` + mandatory.map(a => a.name || a.attributeName || a.id).join(', '));
  await wait(gap);

  // 2. 去重闸门（本地已提交过的链接跳过，直接续跑）
  if (!fs.existsSync(path.join(dir, 'publish_response.json'))) {
    // 2a. 按货源号查。注意：妙手有时会把货源号换成自己生成的编号，所以这一步查不到不代表没上过
    const history = await query(RELEASE_LOOKUP, {pageNo: 1, pageSize: 20, filter: {sourceItemId: listing.key}});
    saveJson(path.join(dir, 'source_history.json'), history);
    assert((history.data?.total ?? 0) === 0, `妙手已有货源号 ${listing.key} 的发布记录，不再提交。用 read-status.cjs 核验`);
    await wait(gap);
    // 2b. 翻最近的发布记录，比对「同店铺 + 同标题」（妙手只支持按货源号筛选，其他筛选条件会被忽略）
    if (!allowSameTitle && !fs.existsSync(path.join(dir, 'box_response.json'))) {
      const pages = ms.dedupeScanPages ?? 30;
      const norm = t => String(t || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
      const head = norm(listing.title).slice(0, 50);
      const hits = [];
      for (let page = 1; page <= pages; page++) {
        const r = await query(RELEASE_LOOKUP, {pageNo: page, pageSize: 20, filter: {}});
        const rows = r.data?.moveCollectDetailList || [];
        for (const x of rows) if (Number(x.shopId) === shopId && norm(x.title).slice(0, 50) === head) hits.push({status: x.status, tiktokProductId: x.platformItemId, sourceItemId: x.sourceItemId, at: x.gmtCreate});
        if (rows.length < 20 || page * 20 >= (r.data?.total ?? 0)) break;
        await wait(gap);
      }
      saveJson(path.join(dir, 'title_history.json'), hits);
      assert(!hits.length, `同店铺已有相同标题的发布记录 ${hits.length} 条（见 title_history.json）。确认是有意上同款多链接，再加 --allow-same-title 运行；同款多链接建议用不同标题测试`);
    }
  }

  // 3. 组装公共采集箱（按 listing 中 SKU 的顺序）
  const colorMap = {}, sizeMap = {}, skuMap = {};
  for (const s of listing.skus) {
    const v1 = s.options[p1], v2 = s.options[p2];
    colorMap[v1] ??= s.image ? {name: v1, imgUrl: s.image, imgUrls: [s.image]} : {name: v1};
    sizeMap[v2] ??= {name: v2};
    skuMap[`;${v1};${v2};`] = {itemNum: s.sellerSku, stock: s.stock, oriStock: s.stock, price: cny(s), oriPrice: cny(s), weight: s.weightKg, packageLength: pkg.packageLength, packageWidth: pkg.packageWidth, packageHeight: pkg.packageHeight};
  }
  const notes = (listing.details || []).map(u => `<p><img src="${esc(u)}" /></p>`).join('') + `<p>${esc(listing.description)}</p>`;
  const boxBody = {
    sourceItemId: listing.key, title: listing.title, notesText: listing.description, notes,
    price: Math.max(...listing.skus.map(cny)), stock: listing.skus.reduce((t, s) => t + s.stock, 0),
    imgUrls: listing.gallery, ...pkg, colorPropName: p1, sizePropName: p2, colorMap, sizeMap, skuMap,
    ...(sizeChart ? {sizeChart} : {}),
  };
  saveJson(path.join(dir, 'box_plan.json'), boxBody);
  if (dryRun) {
    const prices = listing.skus.map(s => s.price);
    const cur = listing.currency ?? cfg.currency ?? '';
    const order = Object.keys(colorMap);
    console.log('\n========== 演练摘要（请逐项核对）==========');
    console.log(`店铺：${whRow.shopName}（${shopId}）  站点：${whRow.site}  仓库：${warehouseId}`);
    console.log(`类目 ID：${cid}  必填属性：${mandatory.length} 个${mandatory.length ? '（已提供 productAttributes）' : ''}`);
    console.log(`标题：${listing.title}`);
    console.log(`主图与副图：${listing.gallery.length} 张  详情图：${(listing.details || []).length} 张  尺码表：${sizeChart ? '有' : '无'}`);
    console.log(`SKU：${listing.skus.length} 个  ${p1}：${order.length} 个（顺序：${order.join(' / ')}）  ${p2}：${Object.keys(sizeMap).join(' / ')}`);
    console.log(`售价：${Math.min(...prices)} – ${Math.max(...prices)} ${cur}  引流 SKU：${listing.skus.filter(s => s.isLead).map(s => s.sellerSku).join(', ') || '无'}`);
    console.log(`妙手货源价（CNY，汇率 ${toCny}）：${Math.min(...listing.skus.map(cny))} – ${Math.max(...listing.skus.map(cny))}`);
    console.log(`总库存：${boxBody.stock}  包裹：${pkg.weight} kg，${pkg.packageLength}×${pkg.packageWidth}×${pkg.packageHeight} cm`);
    console.log('查重：货源号和同店同标题都没有查到发布记录');
    console.log('==========================================');
    console.log('dry-run：已生成 box_plan.json，未调用任何写接口。核对无误后去掉 --dry-run 正式运行');
    return;
  }

  const step = makeStep(dir, query, gap);
  const box = await step('box', COMMON + 'add_common_collect_box_detail', boxBody);
  const commonId = box.data.commonCollectBoxDetailId;
  const claim = await step('claim', COMMON + 'claimed', {detailSerialNumberPlatformList: [{detailId: commonId, platform: 'tiktok', serialNumber: 1}]});
  const detailId = claim.data.platformCollectBoxDetailIdMap.tiktok[commonId];
  await step('shop_claim', TT + 'claim_to_shop', {detailIds: [detailId], shopIds: [shopId]});

  // 4. 读草稿，写回店铺价格、库存、仓库、类目等
  const ref = {detailId, shopId};
  const beforeFile = path.join(dir, 'shop_before.json');
  const before = fs.existsSync(beforeFile) ? readJson(beforeFile) : await query(TT + 'get_shop_collect_item_info', ref);
  saveJson(beforeFile, before);
  const draft = before.data.shopCollectItemInfo;
  assert(Number(draft.shopId) === shopId && Number(draft.detailId) === Number(detailId), '草稿的店铺或 detailId 不一致');
  const bySku = new Map(listing.skus.map(s => [s.sellerSku, s]));
  assert(Object.keys(draft.skuMap).length === bySku.size, '草稿 SKU 数量与计划不一致');
  for (const sku of Object.values(draft.skuMap)) {
    const e = bySku.get(sku.itemNum);
    assert(e, `草稿中出现计划外的 Seller SKU：${sku.itemNum}`);
    Object.assign(sku, {price: e.price, priceIncludeVat: e.price, originPrice: cny(e), stock: e.stock, weight: e.weightKg,
      packageLength: pkg.packageLength, packageWidth: pkg.packageWidth, packageHeight: pkg.packageHeight,
      shopIdToWarehouseIdAndStockMap: {[shopId]: {[warehouseId]: String(e.stock)}}});
  }
  Object.assign(draft, pkg, {cid, deliveryOptionSetType: 'default'}, sizeChart ? {sizeChartType: 'image', sizeChart} : {});
  if (listing.productAttributes) draft.productAttributes = listing.productAttributes;
  if (listing.brandId) draft.brandId = String(listing.brandId);
  await step('shop_save', TT + 'save_shop_collect_item_info', {...ref, ossMd5: before.data.ossMd5, shopCollectItemInfo: draft});

  // 5. 回读核对（只证明草稿状态，发布后仍要看店铺页面）
  const verified = await query(TT + 'get_shop_collect_item_info', ref);
  saveJson(path.join(dir, 'shop_verified.json'), verified);
  const info = verified.data.shopCollectItemInfo;
  assert(Number(info.shopId) === shopId && String(info.cid) === cid && info.title === listing.title, '保存后的店铺 / 类目 / 标题不一致');
  assert(JSON.stringify(info.imgUrls) === JSON.stringify(listing.gallery), '保存后的图片顺序不一致');
  if (sizeChart) assert(info.sizeChart === sizeChart, '保存后的尺码图不一致');
  if (listing.brandId) assert(String(info.brandId) === String(listing.brandId), '品牌未保存成功');
  assert(Object.keys(info.skuMap).length === bySku.size, '保存后的 SKU 数量不一致');
  for (const sku of Object.values(info.skuMap)) {
    const e = bySku.get(sku.itemNum);
    assert(e && sku.price === e.price && sku.priceIncludeVat === e.price && sku.weight === e.weightKg
      && sku.shopIdToWarehouseIdAndStockMap?.[shopId]?.[warehouseId] === String(e.stock), `保存后的 SKU 不一致：${sku.itemNum}`);
  }
  await wait(gap);

  // 6. 提交发布
  await step('publish', TT + 'save_move_collect_task', {shopIds: [shopId], detailIds: [detailId]});
  await wait(gap * 2);
  let record;
  for (let page = 1; page <= 3 && !record; page++) {
    const status = await query(RELEASE_LOOKUP, {pageNo: page, pageSize: 20, filter: {}});
    record = status.data.moveCollectDetailList?.find(r => String(r.collectBoxDetailId) === String(detailId) && Number(r.shopId) === shopId);
    if (!record) await wait(gap);
  }
  saveJson(path.join(dir, 'publish_status.json'), record ?? {detailId, shopId, status: 'submitted_waiting_for_record'});
  console.log(JSON.stringify({key: listing.key, detailId, status: record?.status ?? 'submitted', tiktokProductId: record?.platformItemId ?? null}));
  console.log('提醒：提交成功 ≠ 已上架。审核通过后到店铺后台核对价格、规格、属性，再更新状态。');
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error('用法: node connectors/miaoshou/listing-run.cjs <listing_ready.json> [--dry-run] [--allow-same-title]'); process.exit(2); }
  run(file, {dryRun: process.argv.includes('--dry-run'), allowSameTitle: process.argv.includes('--allow-same-title')}).catch(e => { console.error('❌ ' + e.message); process.exitCode = 1; });
}
