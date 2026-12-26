// 妙手 ERP 开放 API 客户端（签名 + 调用 + 限流重试）
// 凭据只从环境变量读取：MIAOSHOU_APP_KEY / MIAOSHOU_APP_SECRET
// 命令行：node connectors/miaoshou/client.cjs <endpoint> '<json body>' [output.json]
const fs = require('node:fs');
const crypto = require('node:crypto');
const {setTimeout: wait} = require('node:timers/promises');

const BASE = 'https://openapi-erp.91miaoshou.com';
const PREFIX = '/open/v1/product/';

function credentials() {
  const appKey = process.env.MIAOSHOU_APP_KEY;
  const secret = process.env.MIAOSHOU_APP_SECRET;
  if (!appKey || !secret) throw new Error('缺少环境变量 MIAOSHOU_APP_KEY / MIAOSHOU_APP_SECRET');
  return {appKey, secret};
}

async function call(endpoint, body, {timeoutMs = 20000} = {}) {
  const {appKey, secret} = credentials();
  const path = PREFIX + endpoint.replace(/^\/+/, '');
  const payload = JSON.stringify(body); // 签名字节必须与发送字节一致
  const timestamp = String(Math.floor(Date.now() / 1000));
  const sign = crypto.createHmac('sha256', secret).update(secret + path + timestamp + appKey + payload + secret).digest('hex');
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'x-app-key': appKey, 'x-timestamp': timestamp, 'x-sign': sign},
    body: payload,
    signal: AbortSignal.timeout(timeoutMs),
  });
  return {httpStatus: res.status, ...parseSafe(await res.text())};
}

// 19 位商品 ID 等大整数超出 JS 数字精度，解析前先转成字符串，避免末几位被改掉
function parseSafe(text) {
  return JSON.parse(text.replace(/([:\[,]\s*)(-?\d{16,})(?=\s*[,\]}])/g, '$1"$2"'));
}

// 成功返回结果；限流自动重试；其他失败抛错
async function query(endpoint, body, {retries = 4, backoffMs = 1400} = {}) {
  for (let n = 0; n < retries; n++) {
    const r = await call(endpoint, body);
    if (r.result === 'success') return r;
    if (r.code !== 'accountApiQpsRateLimit') throw new Error(`${endpoint}: ${r.code || ''} ${r.message || ''}`.trim());
    await wait(backoffMs);
  }
  throw new Error(`${endpoint}: API 限流，稍后再试`);
}

module.exports = {call, query, parseSafe};

if (require.main === module) {
  const [endpoint, body, output] = process.argv.slice(2);
  if (!endpoint) { console.error("用法: node client.cjs <endpoint> '<json body>' [output.json]"); process.exit(2); }
  call(endpoint, JSON.parse(body || '{}')).then(r => {
    if (output) fs.writeFileSync(output, JSON.stringify(r, null, 2));
    console.log(JSON.stringify(r));
    if (r.result !== 'success') process.exitCode = 1;
  }).catch(e => { console.error(e.cause?.code || e.name, e.message); process.exitCode = 1; });
}
