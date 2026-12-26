// 从「链接文件夹」自动生成 listing_ready.json（不用手写 JSON）
//
// 用法：
//   node scripts/build-listing.cjs <链接文件夹> --init   第一次：生成空白模板和「图片URL对照表.csv」
//   node scripts/build-listing.cjs <链接文件夹>          填好以后：生成 listing_ready.json 并校验
//
// 链接文件夹结构：
//   链接设置.json        货源号、类目 ID、规格名、尺码表文件、包裹尺寸
//   SKU表.csv            每个 SKU 一行
//   上架文案.txt         Title / Description
//   图片URL对照表.csv    每张图的 URL（传图后填）
//   主图与副图/  详情图/  规格图/
const fs = require('node:fs');
const path = require('node:path');
const {saveJson, loadConfig} = require('./lib.cjs');
const {check} = require('./check-listing.cjs');

const IMG_DIRS = {gallery: '主图与副图', details: '详情图', sku: '规格图'};
const TYPE_NAME = {gallery: '主图与副图', details: '详情图', sku: '规格图'};
const IMG_EXT = /\.(png|jpe?g|webp)$/i;
const TEMPLATES = path.join(__dirname, '..', 'templates', 'link-folder');

// ---------- CSV（兼容 Excel 存的 UTF-8 / UTF-8 BOM / GBK） ----------
function readText(file) {
  const buf = fs.readFileSync(file);
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) {
    try { text = new TextDecoder('gbk').decode(buf); } catch { /* 运行环境不支持 GBK 时保持原样 */ }
  }
  return text.replace(/^\uFEFF/, '');
}
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell); if (row.some(c => c.trim() !== '')) rows.push(row);
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v);
function writeCsv(file, header, rows) {
  const lines = [header.join(','), ...rows.map(r => header.map(h => csvCell(r[h] ?? '')).join(','))];
  fs.writeFileSync(file, '\uFEFF' + lines.join('\r\n') + '\r\n'); // 带 BOM，Excel 打开不乱码
}

// ---------- --init：生成模板与图片对照表 ----------
function init(dir) {
  fs.mkdirSync(dir, {recursive: true});
  for (const d of Object.values(IMG_DIRS)) fs.mkdirSync(path.join(dir, d), {recursive: true});
  for (const f of ['链接设置.json', 'SKU表.csv', '上架文案.txt']) {
    const dest = path.join(dir, f);
    if (!fs.existsSync(dest)) { fs.copyFileSync(path.join(TEMPLATES, f), dest); console.log(`已生成模板：${f}`); }
  }
  const tableFile = path.join(dir, '图片URL对照表.csv');
  const old = fs.existsSync(tableFile) ? parseCsv(readText(tableFile)) : [];
  const known = new Map(old.map(r => [`${r['类型']}|${r['本地文件']}`, r['URL']]));
  const rows = [];
  for (const [type, d] of Object.entries(IMG_DIRS)) {
    const files = fs.readdirSync(path.join(dir, d)).filter(f => IMG_EXT.test(f)).sort((a, b) => a.localeCompare(b, 'zh', {numeric: true}));
    files.forEach((f, i) => rows.push({类型: TYPE_NAME[type], 序号: i + 1, 本地文件: f, URL: known.get(`${TYPE_NAME[type]}|${f}`) || ''}));
  }
  writeCsv(tableFile, ['类型', '序号', '本地文件', 'URL'], rows);
  console.log(`已更新：图片URL对照表.csv（${rows.length} 张图，主图与副图按文件名排序，第 1 张为主图）`);
  console.log('下一步：把图片传到图片空间，把每张图的 URL 填进对照表；填好链接设置、SKU表、上架文案，再不带 --init 运行本命令。');
}

// ---------- 生成 listing_ready.json ----------
function build(dir) {
  const need = f => { const p = path.join(dir, f); if (!fs.existsSync(p)) throw new Error(`缺少 ${f}（先运行 --init 生成模板）`); return p; };
  const settings = JSON.parse(readText(need('链接设置.json')));
  const skuRows = parseCsv(readText(need('SKU表.csv')));
  const imgRows = parseCsv(readText(need('图片URL对照表.csv')));
  const copy = readText(need('上架文案.txt'));
  const problems = [];

  // 文案：Title 下一行是标题；Description 到 --- 或文件末尾
  const lines = copy.split(/\r?\n/);
  const ti = lines.findIndex(l => l.trim().toLowerCase() === 'title');
  const di = lines.findIndex(l => l.trim().toLowerCase() === 'description');
  const title = ti >= 0 ? (lines.slice(ti + 1).find(l => l.trim()) || '').trim() : '';
  let description = '';
  if (di >= 0) { const end = lines.findIndex((l, i) => i > di && l.trim() === '---'); description = lines.slice(di + 1, end > 0 ? end : undefined).join('\n').trim(); }
  if (!title || title.includes('在这一行写标题')) problems.push('上架文案.txt：还没写标题（在 Title 下一行写标题）');
  if (!description || description.includes('在这里写描述')) problems.push('上架文案.txt：还没写描述（在 Description 下面写描述）');

  // 图片
  const byType = t => imgRows.filter(r => r['类型'] === TYPE_NAME[t]).sort((a, b) => Number(a['序号']) - Number(b['序号']));
  const missing = imgRows.filter(r => !/^https?:\/\//.test(r['URL']));
  for (const r of missing) problems.push(`图片URL对照表：${r['类型']} ${r['本地文件']} 还没填 URL`);
  const gallery = byType('gallery').map(r => r['URL']);
  const details = byType('details').map(r => r['URL']);
  const urlOf = name => {
    const base = path.basename(String(name || ''));
    const hit = imgRows.find(r => r['本地文件'] === base);
    return hit?.['URL'] || '';
  };
  let sizeChartIndex;
  if (settings.sizeChartFile) {
    sizeChartIndex = byType('gallery').findIndex(r => r['本地文件'] === path.basename(settings.sizeChartFile));
    if (sizeChartIndex < 0) { problems.push(`链接设置.json：尺码表文件 ${settings.sizeChartFile} 不在「主图与副图」里`); sizeChartIndex = undefined; }
  }

  // SKU
  const props = settings.variantProps || [];
  const missingSkuImg = new Set(); // 同一张规格图只报一次
  const num = (v, label, row) => { const n = Number(String(v).replace(/[,，\s$€£¥]/g, '')); if (!(n >= 0) || String(v).trim() === '') problems.push(`SKU表第 ${row} 行：${label}「${v}」不是数字`); return n; };
  const skus = skuRows.map((r, i) => {
    const row = i + 2;
    const options = {};
    props.forEach((p, k) => { options[p] = r[`规格${k + 1}`] ?? r[p] ?? ''; });
    const image = urlOf(r['规格图']);
    if (r['规格图'] && !image) missingSkuImg.add(path.basename(r['规格图']));
    const sku = {options, sellerSku: r['Seller SKU'], image, price: num(r['售价'], '售价', row), stock: num(r['库存'], '库存', row), weightKg: num(r['重量kg'], '重量kg', row)};
    if (r['件数']) sku.packCount = num(r['件数'], '件数', row);
    if (/^(是|y|yes|true|1)$/i.test(r['是否引流'] || '')) sku.isLead = true;
    if (r['货源价CNY']) sku.originPriceCny = num(r['货源价CNY'], '货源价CNY', row);
    return sku;
  });

  for (const f of missingSkuImg) {
    const inTable = imgRows.some(r => r['本地文件'] === f);
    if (!inTable) problems.push(`SKU表：规格图 ${f} 不在规格图文件夹里（文件名对不上？）`);
    // 在对照表里但没填 URL 的，上面「还没填 URL」已经报过，不重复
  }

  const listing = {
    key: settings.key, categoryId: String(settings.categoryId || ''), title, description,
    gallery, ...(sizeChartIndex != null ? {sizeChartIndex} : {}), details, variantProps: props,
    ...(settings.site ? {site: settings.site} : {}), ...(settings.currency ? {currency: settings.currency} : {}),
    brandId: settings.brandId ?? null, productAttributes: settings.productAttributes ?? null,
    ...(settings.package ? {package: settings.package} : {}), skus,
  };
  const out = path.join(dir, 'listing_ready.json');
  saveJson(out, listing);

  let cfg = {};
  try { cfg = loadConfig(dir); } catch { console.log('ℹ️  没找到 config.json，按默认规则校验'); }
  let {errors, warnings} = check(listing, cfg);
  // 图片 URL 还没填齐时，图片数量、尺码表位置这类错误是连带出来的，先不报
  if (missing.length) {
    errors = errors.filter(e => !/sizeChartIndex/.test(e));
    warnings = warnings.filter(w => !/没有规格图/.test(w));
  }
  console.log(`已生成：${out}`);
  console.log(`标题：${title}\n主图与副图 ${gallery.length} 张 · 详情图 ${details.length} 张 · SKU ${skus.length} 个`);
  [...warnings].forEach(w => console.log('⚠️  ' + w));
  const all = [...problems, ...errors];
  all.forEach(e => console.log('❌ ' + e));
  console.log(all.length ? `\n还有 ${all.length} 个问题，改好后重新运行` : '\n✅ 资料齐全，校验通过。下一步：用连接器 --dry-run 演练');
  process.exitCode = all.length ? 1 : 0;
}

if (require.main === module) {
  try {
    const dir = process.argv[2];
    if (!dir) { console.error('用法: node scripts/build-listing.cjs <链接文件夹> [--init]'); process.exit(2); }
    if (process.argv.includes('--init')) init(path.resolve(dir)); else build(path.resolve(dir));
  } catch (e) { console.error('❌ ' + e.message); process.exitCode = 1; }
}
