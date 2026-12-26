// 保本价 / 上架价计算器（参数全部在 config.json 的 pricing.calc 里，由你自己定）
// 用法：node scripts/price-calc.cjs --cost 21 --weight 0.48 --packs 1,3
//   --cost   单件进货成本（成本币种，如人民币）
//   --weight 单件重量 kg
//   --packs  要算的件数，逗号分隔（多件装按实际件数算成本、重量，不是单件价乘件数）
// 公式：保本价 = (总成本 ÷ 汇率 + 每单固定费) ÷ (1 − 各项按售价收取的费率之和)
//       上架价 = 保本价按 roundTo 取整后 × multiplier
const {loadConfig} = require('./lib.cjs');

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; }

function shipping(c, kg) {
  const s = c.shipping || {};
  let fee = (s.perKg || 0) * kg;
  for (const t of s.tiers || []) { if (t.underKg == null || kg < t.underKg) { fee += t.add || 0; break; } }
  return fee;
}

function roundUp(p, to) {
  if (to === '.99') return Math.ceil(p - 0.99 + 1e-9) + 0.99;
  if (to === '.9') return Math.ceil((p - 0.9) + 1e-9) + 0.9;
  if (typeof to === 'number') return Math.ceil(p / to) * to;
  return Math.ceil(p * 100) / 100;
}

function calc(c, cost, weight, pack) {
  const goods = cost * pack, kg = weight * pack;
  const parts = {
    货值: goods,
    人工: (c.perUnitCost || 0) * pack,
    包装: c.perOrderCost || 0,
    货损: goods * (c.lossRate || 0),
    运费: shipping(c, kg),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  const tax = c.salesTaxRate || 0;
  const rateSum = (c.feeRates || []).reduce((a, f) => a + f.rate * (f.onTaxInclusive ? 1 + tax : 1), 0);
  if (rateSum >= 1) throw new Error('费率之和 ≥ 100%，检查 pricing.calc.feeRates');
  const breakEven = (total / c.exchangeRate + (c.fixedFeePerOrder || 0)) / (1 - rateSum);
  const rounded = roundUp(breakEven, c.roundTo);
  const listPrice = Math.round(rounded * (c.multiplier || 1) * 100) / 100;
  return {pack, kg: +kg.toFixed(3), parts, total: +total.toFixed(2), breakEven: +breakEven.toFixed(2), rounded: +rounded.toFixed(2), listPrice};
}

module.exports = {calc};

if (require.main === module) {
  try {
    const cfg = loadConfig(process.cwd());
    const c = cfg.pricing?.calc;
    if (!c?.exchangeRate) throw new Error('config.json 里没有 pricing.calc（参考 config.example.json 填写你自己的参数）');
    const cost = Number(arg('cost')), weight = Number(arg('weight'));
    if (!(cost > 0) || !(weight > 0)) throw new Error('用法: node scripts/price-calc.cjs --cost 单件成本 --weight 单件重量kg --packs 1,3');
    const packs = String(arg('packs', '1')).split(',').map(Number);
    console.log(`成本币种→售价币种汇率 ${c.exchangeRate}，费率合计按售价 ${((c.feeRates || []).reduce((a, f) => a + f.rate * (f.onTaxInclusive ? 1 + (c.salesTaxRate || 0) : 1), 0) * 100).toFixed(2)}%`);
    for (const p of packs) {
      const r = calc(c, cost, weight, p);
      const detail = Object.entries(r.parts).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' + ');
      console.log(`\n${p} 件装：重量 ${r.kg} kg\n  总成本 ${r.total}（${detail}）\n  保本价 ${r.breakEven} → 取整 ${r.rounded} → 上架价 ${r.listPrice}`);
    }
    console.log('\n这只是按你的参数算出来的建议价，最终价格由你确认后再填进 SKU 表。');
  } catch (e) { console.error('❌ ' + e.message); process.exitCode = 1; }
}
