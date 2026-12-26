// MindVideo（gpt-image-2）做图：一张参考图 + 若干张商品底图 → 生成一张新图
// 密钥只从环境变量读取：MINDVIDEO_API_KEY
// 用法：node image-tools/mindvideo/generate.cjs <任务.json>
// 任务.json 示例见 image-tools/job.example.json
// 同一个 tag 已经生成成功过就直接跳过，不重复扣费；网络失败重跑时沿用同一个幂等键。
const fs = require('node:fs');
const path = require('node:path');
const {setTimeout: wait} = require('node:timers/promises');

const BASE = 'https://api.mindvideo.ai';
// MindVideo 在 Cloudflare 后面，不带浏览器 UA 会被拦（403 / 错误 1010）
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function key() {
  const k = process.env.MINDVIDEO_API_KEY;
  if (!k) throw new Error('缺少环境变量 MINDVIDEO_API_KEY');
  return k;
}

async function req(method, p, body, idem) {
  const headers = {'User-Agent': UA, Authorization: 'Bearer ' + key(), 'Content-Type': 'application/json', Accept: 'application/json'};
  if (idem) headers['Idempotency-Key'] = idem; // 只能用英文、数字、横线
  const res = await fetch(BASE + p, {method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000)});
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text.slice(0, 300); }
  if (res.status === 402) throw new Error('做图网站余额不足（402），请充值后重跑；本次没有扣费');
  if (res.status >= 400) throw new Error(`HTTP ${res.status}: ${typeof data === 'string' ? data : JSON.stringify(data).slice(0, 300)}`);
  return data;
}

// 本地图片转 data URI；网络图片原样传（做图网站自己去取）
function toImageInput(src, baseDir) {
  if (/^(https?:|data:)/.test(src)) return src;
  const file = path.resolve(baseDir, src);
  const buf = fs.readFileSync(file);
  if (buf.length > 4 * 1024 * 1024) console.log(`⚠️  ${path.basename(file)} 超过 4MB，建议先缩到长边 1600px 左右再传`);
  const ext = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg');
  return `data:image/${ext};base64,${buf.toString('base64')}`;
}

async function generate(job, baseDir = process.cwd()) {
  const outDir = path.resolve(baseDir, job.outDir || '.');
  fs.mkdirSync(outDir, {recursive: true});
  const tag = String(job.tag || '').replace(/[^A-Za-z0-9_-]/g, '_');
  if (!tag) throw new Error('任务缺少 tag（英文、数字、下划线）');
  const recFile = path.join(outDir, `${tag}_record.json`);
  const old = fs.existsSync(recFile) ? JSON.parse(fs.readFileSync(recFile, 'utf8')) : null;
  if (old?.urls?.length) { console.log(`已生成过 ${tag}，跳过（要重做请换一个 tag，如 ${tag}_v2）`); return old; }

  const rec = {tag, prompt: job.prompt, images: job.images, size: job.size || '1:1', resolution: job.resolution || '1k', createdAt: new Date().toISOString()};
  const input = {prompt: job.prompt, size: rec.size, resolution: rec.resolution, n: 1, image_urls: (job.images || []).map(s => toImageInput(s, baseDir))};
  const submit = old?.taskId ? {task_id: old.taskId} : await req('POST', '/api/v1/tasks', {model: job.model || 'gpt-image-2', input}, `listing_${tag}`);
  rec.taskId = submit.task_id || submit.id;
  fs.writeFileSync(recFile, JSON.stringify(rec, null, 1)); // 先记下任务号，断了能接着查
  if (!rec.taskId) throw new Error('提交失败：' + JSON.stringify(submit).slice(0, 300));

  const t0 = Date.now(); let s;
  while (Date.now() - t0 < 10 * 60 * 1000) {
    s = await req('GET', '/api/v1/tasks/' + rec.taskId);
    if (['succeeded', 'failed', 'cancelled', 'canceled'].includes(s.status)) break;
    await wait(6000);
  }
  rec.status = s?.status; rec.cost = s?.cost_actual;
  rec.urls = ((s?.output || {}).images || []).map(i => (typeof i === 'string' ? i : i.url));
  for (const [i, u] of rec.urls.entries()) {
    try {
      const r = await fetch(u, {headers: {'User-Agent': UA}, signal: AbortSignal.timeout(120000)});
      const f = path.join(outDir, `${tag}_${i + 1}.png`);
      fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
      rec.files = [...(rec.files || []), f];
    } catch (e) { console.log(`⚠️  下载失败（网址已记录，可在浏览器里打开）：${u}`); }
  }
  fs.writeFileSync(recFile, JSON.stringify(rec, null, 1));
  console.log(`${tag}: ${rec.status}${rec.cost != null ? '，费用 ' + rec.cost : ''}${rec.files ? '，已保存 ' + rec.files.join(', ') : ''}`);
  return rec;
}

module.exports = {generate};

if (require.main === module) {
  const f = process.argv[2];
  if (!f) { console.error('用法: node image-tools/mindvideo/generate.cjs <任务.json>'); process.exit(2); }
  const jobs = [].concat(JSON.parse(fs.readFileSync(f, 'utf8')));
  (async () => { for (const j of jobs) await generate(j, path.dirname(path.resolve(f))); })()
    .catch(e => { console.error('❌ ' + e.message); process.exitCode = 1; });
}
