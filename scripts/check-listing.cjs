// 发布前校验 listing_ready.json（只读，与连接器无关）
// 用法：node scripts/check-listing.cjs <listing_ready.json>
const fs = require('node:fs');
const path = require('node:path');
const {readJson, loadConfig} = require('./lib.cjs');

const PACK_WORDS = /\b\d+\s*(pc|pcs|pack|pk|count|ct)\b|\b(pack of|set of)\b|件装|\d+\s*件/i;
const PLACEHOLDER_PRICES = new Set([0.01, 0.1, 1]);

function check(listing, cfg = {}) {
  const errors = [], warnings = [];
  const err = m => errors.push(m), warn = m => warnings.push(m);
  const rules = {optionNoPackCount: true, multipackFirst: false, ...(cfg.rules || {})};
  const pricing = cfg.pricing || {};
  const img = cfg.images || {};
  const galleryMin = img.gallery?.min ?? 1, galleryMax = img.gallery?.max ?? 9, detailsMin = img.details?.min ?? 0;

  // 基本信息
  for (const f of ['key', 'title', 'description', 'categoryId']) if (!listing[f]) err(`缺少 ${f}`);
  const gallery = listing.gallery || [];
  if (gallery.length < galleryMin || gallery.length > galleryMax) err(`主图与副图数量应为 ${galleryMin}–${galleryMax} 张，当前 ${gallery.length}`);
  const filled = gallery.filter(Boolean);
  if (new Set(filled).size !== filled.length) err('主图与副图有重复 URL');
  if ((listing.details || []).length < detailsMin) err(`详情图至少 ${detailsMin} 张`);
  if (listing.sizeChartIndex != null && !gallery[listing.sizeChartIndex]) err('sizeChartIndex 指向的图片不存在');

  // 规格维度
  const props = listing.variantProps || [];
  if (props.length < 1 || props.length > 2) err('variantProps 需要 1–2 个规格维度，如 ["Color","Size"]');

  // SKU
  const skus = listing.skus || [];
  if (!skus.length) err('没有 SKU');
  const skuRe = cfg.sku?.pattern ? new RegExp(cfg.sku.pattern) : null;
  const seenSku = new Set(), seenOpt = new Set();
  for (const s of skus) {
    const values = props.map(p => s.options?.[p]);
    const tag = s.sellerSku || values.join('/');
    if (values.some(v => !v)) err(`${tag}: 缺少规格值（${props.join(', ')}）`);
    const optKey = values.join('|');
    if (seenOpt.has(optKey)) err(`${tag}: 规格组合重复`);
    seenOpt.add(optKey);

    if (!s.sellerSku) err(`${tag}: 缺少 Seller SKU`);
    else {
      if (seenSku.has(s.sellerSku)) err(`${tag}: Seller SKU 重复`);
      seenSku.add(s.sellerSku);
      if (skuRe && !skuRe.test(s.sellerSku)) err(`${tag}: Seller SKU 不符合 config.sku.pattern`);
      if (/\s/.test(s.sellerSku)) err(`${tag}: Seller SKU 含空格`);
    }

    if (rules.optionNoPackCount) for (const v of values) if (v && PACK_WORDS.test(v)) err(`${tag}: 买家可见规格值「${v}」含件数词（件数写在规格图和描述里）`);
    for (const v of values) {
      if (v && v.includes('+')) {
        const parts = v.split('+').map(x => x.trim().toLowerCase());
        if (new Set(parts).size !== parts.length) err(`${tag}: 组合「${v}」内有重复值`);
      }
    }

    if (!s.image) warn(`${tag}: 没有规格图`);
    if (!(typeof s.price === 'number' && s.price > 0)) err(`${tag}: 价格无效（${s.price}）`);
    else {
      if (PLACEHOLDER_PRICES.has(s.price)) err(`${tag}: 价格 ${s.price} 疑似占位价`);
      if (pricing.min != null && s.price < pricing.min) err(`${tag}: 价格 ${s.price} 低于 config.pricing.min ${pricing.min}`);
      if (pricing.max != null && s.price > pricing.max) err(`${tag}: 价格 ${s.price} 高于 config.pricing.max ${pricing.max}`);
    }
    if (!(Number.isInteger(s.stock) && s.stock >= 0)) err(`${tag}: 库存无效`);
    if (!(s.weightKg > 0)) err(`${tag}: 重量无效`);
  }

  // 引流 SKU 数量
  if (pricing.maxLeadSkuPerListing != null) {
    const lead = skus.filter(s => s.isLead);
    if (lead.length > pricing.maxLeadSkuPerListing) err(`引流 SKU 有 ${lead.length} 个，config 限制每条链接最多 ${pricing.maxLeadSkuPerListing} 个`);
  }

  // 多件装置顶（按第一个规格维度的出现顺序）
  if (rules.multipackFirst && props.length) {
    if (skus.some(s => s.packCount == null)) err('开启了 multipackFirst，但有 SKU 没填 packCount');
    else {
      const first = [];
      for (const s of skus) if (!first.some(f => f.v === s.options[props[0]])) first.push({v: s.options[props[0]], n: s.packCount});
      for (let i = 1; i < first.length; i++) if (first[i].n > first[i - 1].n) { err(`规格顺序：多件装「${first[i].v}」应排在「${first[i - 1].v}」前面`); break; }
    }
  }
  return {errors, warnings};
}

module.exports = {check};

if (require.main === module) {
  try {
    const file = process.argv[2];
    if (!file) { console.error('用法: node scripts/check-listing.cjs <listing_ready.json>'); process.exit(2); }
    const full = path.resolve(file);
    if (!fs.existsSync(full)) throw new Error(`找不到文件：${full}`);
    let listing;
    try { listing = readJson(full); } catch (e) { throw new Error(`${path.basename(full)} 不是有效的 JSON：${e.message}`); }
    // 校验不依赖 ERP；没有 config.json 时用默认规则，并提示一行
    let cfg = {};
    try { cfg = loadConfig(path.dirname(full)); } catch { console.log('ℹ️  没找到 config.json，按默认规则校验（复制 config.example.json 为 config.json 可自定义规则）'); }
    const {errors, warnings} = check(listing, cfg);
    warnings.forEach(w => console.log('⚠️  ' + w));
    errors.forEach(e => console.log('❌ ' + e));
    console.log(errors.length ? `\n未通过：${errors.length} 个错误` : `\n✅ 通过（${warnings.length} 个提醒）`);
    process.exitCode = errors.length ? 1 : 0;
  } catch (e) {
    console.error('❌ ' + e.message);
    process.exitCode = 1;
  }
}
