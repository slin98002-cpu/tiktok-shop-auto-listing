// 公共工具（与连接器无关）：读写 JSON、读配置、幂等写步骤
const fs = require('node:fs');
const path = require('node:path');
const {setTimeout: wait} = require('node:timers/promises');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const saveJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2));
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

// 查找顺序：环境变量 LISTING_CONFIG → 起始目录及其上级 → 仓库根目录
function loadConfig(startDir = process.cwd()) {
  const tried = [];
  if (process.env.LISTING_CONFIG) tried.push(process.env.LISTING_CONFIG);
  let dir = path.resolve(startDir);
  for (let i = 0; i < 5; i++) { tried.push(path.join(dir, 'config.json')); const up = path.dirname(dir); if (up === dir) break; dir = up; }
  tried.push(path.join(__dirname, '..', 'config.json'));
  const file = tried.find(f => fs.existsSync(f));
  assert(file, '找不到 config.json：请复制 config.example.json 为 config.json 并填写');
  return readJson(file);
}

// 幂等写步骤：
// - 已有 response：复用，不重发
// - 有 request 无 response：结果未知，拒绝继续（先人工核对上架通道）
// - queryFn(endpoint, body) 由连接器提供，成功返回对象，失败抛错
function makeStep(dir, queryFn, intervalMs = 1200) {
  return async function step(name, endpoint, body) {
    const reqFile = path.join(dir, `${name}_request.json`);
    const resFile = path.join(dir, `${name}_response.json`);
    if (fs.existsSync(resFile)) return readJson(resFile);
    assert(!fs.existsSync(reqFile), `${name}: 已有请求但没有回执（结果未知）。先在上架通道后台核对；确认没有成功后，删除 ${path.basename(reqFile)} 再重试`);
    saveJson(reqFile, body);
    const r = await queryFn(endpoint, body);
    saveJson(resFile, r);
    await wait(intervalMs);
    return r;
  };
}

module.exports = {readJson, saveJson, assert, loadConfig, makeStep, wait};
