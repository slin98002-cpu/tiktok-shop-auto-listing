# TikTok Shop 自动上架 Skill

![version](https://img.shields.io/badge/version-0.2.1-blue) ![status](https://img.shields.io/badge/状态-持续更新中-brightgreen) ![license](https://img.shields.io/badge/license-MIT-lightgrey)

> 🔄 **本项目持续更新中。** 内容来自真实 TikTok Shop 店铺的日常运营，新踩的坑、新规则、新工序会不断加进来。点右上角 **Watch → Custom → Releases** 订阅新版本，觉得有用欢迎点个 ⭐。更新也会同步发在抖音「跨个境先」。

## 👋 写在前面：这个包不是给你"用"的，是给你的 AI Agent 用的

你不需要会写代码，也不需要会敲命令。

这个仓库是一份**写给 AI Agent 的上架说明书**。你把它交给任何一个 AI Agent（比如 Claude、Codex，或者你在用的其他 Agent），说一句「帮我把 A100 上架 1 条到我的店」，它就会照着这份说明书，像一个熟练的运营一样一步步做完：

**算价 → 找爆款竞品 → 照着竞品做图 → 自查 → 传图 → 生成 SKU → 上架 → 回读核对 → 跟进审核**

**第一次跑**，它会在关键地方停下来问你：选哪个竞品、规格图样图行不行、价格怎么算、要不要正式上架……你每拍一次板，它就把你的决定**记进 `规则.md`**。

**规则定好以后**，你只要说一句「帮我把 A100 上架到 1 店」，它就照你的规则从头跑到上架结束，中间不再打扰你。只有遇到规则里没写到的情况，或者出了问题，才会停下来问你。

### 🎬 先看一遍真实上架过程



https://github.com/user-attachments/assets/b5063d2f-b665-4c3b-aa98-4be381089b01


完整版见抖音「跨个境先」

### 📋 这是我真实跑过的一条链接

这套流程不是想出来的，是我在自己店里完整跑通一遍后整理的：

- 1 个款，9 个颜色，单件装 + 三件装，**112 个 SKU**
- 9 张主副图 + 16 张规格图，全部由 AI 按竞品复刻生成。**做图可以不额外花钱**：Agent 自带生图功能的，直接用它做，只消耗 token；没有的话再接第三方生图接口（我这次用的是 MindVideo，整条链接约 $0.25）
- 从原始资料到店铺在售，中间我只做了几次确认

踩过的坑（AI 照抄竞品模特的内裤边、logo 画反、某个颜色滚边画错……）都写进了流程，你的 AI Agent 不用再踩一遍。

### 🧰 你需要准备三样东西

1. **商品资料**：款号、成本、重量、材质，供应商的尺寸表，每个颜色一张清楚的商品图
2. **一个 AI 做图工具**：能「参考图 + 你的商品图 → 新图」就行。有些 Agent 自带做图功能，直接用；没有就自己接一个生图接口
3. **一个上架通道**：ERP（比如妙手）或者平台官方接口。**这一项不能省**：让 Agent 直接打开商家后台模拟人工点击批量上架，容易被平台判成异常操作、导致违规；ERP 走的是 TikTok Shop 官方开放接口，是平台允许的上架方式，批量上架更稳

准备好了，把这个仓库丢给你的 AI Agent，剩下的交给它。

### 🙅 它不会做的事

- 不替你定价：价格公式是你的，它只照着算、帮你防错
- 不替你输密码、不解验证码
- 不经你同意不上架；接口说"成功"了也不算数，要看到店铺里真的在售才叫上架成功

📮 有问题提 Issue，更新会同步在抖音「跨个境先」。

---

一个给 AI Agent（Claude、Codex 等）用的 **skill**：让 AI 把一个商品**从原始资料一条龙做到在售**：算价、找爆款竞品、复刻做图并自查、自动传图、生成 SKU、上架、回读核对、跟进审核。每一步留证据，**宁可停下核对，也不重复上架**。流程来自真实店铺的完整实操。

- 🌍 站点：**所有 TikTok Shop 站点通用**，跨境店、本土店都能用。站点和币种在配置里填
- 📦 类目：通用，任何类目都能用；类目特有要求放在示例里，可选参考
- 🔌 插件：做图工具和上架通道都可替换，自带 **MindVideo** 做图示例和 **妙手 ERP** 上架连接器

**English:** An AI-agent skill that takes a product from raw data to a live TikTok Shop listing (any marketplace): pricing, competitor research, AI image recreation with self-checks, automated image upload, SKU generation, listing with read-back verification and review follow-up. Image tools and listing channels are pluggable (MindVideo and Miaoshou ERP included). Actively maintained.

---

## 开始前要准备

三样东西见上面「写在前面」，详细清单见 [references/prepare.md](references/prepare.md)。

## 一条龙流程

| # | 步骤 | 谁来做 |
| --- | --- | --- |
| 0 | 读 `规则.md`：你定过的规则直接照做 | AI |
| 1 | 资料核对：商品资料、规格数据、底图 | AI 检查，缺了问你 |
| 2 | 算价：按你的公式算保本价和上架价 | AI 算，你确认 |
| 3 | 找竞品：相似款里的爆款 | AI 搜，你选定 |
| 4 | 做主副图：逐张复刻竞品构图，商品换成你的，对照底图自查 | AI |
| 5 | 做规格图：先出样图 | AI 做，你确认样图 |
| 6 | 标题、描述、SKU 表 | AI |
| 7 | 自动传图到图片空间 | AI |
| 8 | 生成上架数据 + 演练 | AI，演练摘要给你看 |
| 9 | 正式上架 + 回读逐 SKU 核对 | 你同意后 AI 执行 |
| 10 | 跟进审核、后台核对、归档 | AI，未通过时你判断 |

## 它能做什么

- ✅ **算价**：按你自己的公式和参数算保本价、上架价，多件装按实际件数算（`price-calc.cjs`）
- ✅ **做图**：按竞品逐张复刻，提示词模板 + 逐张自查清单 + 不重复扣费
- ✅ **自动传图**：网络图片批量导入 + 页面内上传本地图，自动取回地址
- ✅ **不用手写 JSON**：填表格和文本，自动生成上架数据并校验
- ✅ **SKU 与价格防错**：Seller SKU 唯一、规格不缺不重、拦截占位价和超范围价格
- ✅ **防重复上架**：本地回执 + 货源号 + 同店同标题三道查重，结果未知时拒绝重发
- ✅ **一条命令上架**（妙手）：建品 → 到店 → 写价格库存 → 回读核对 → 提交发布
- ✅ **上架后**：拿 TikTok 商品 ID，跟进审核，后台核对

## 快速开始

> 💡 **不会用命令行也没关系。** 这个包本来就是给 AI Agent 用的：把整个文件夹交给你的 AI Agent，告诉它「帮我把 A100 上架 1 条到我的店」，它会按 `SKILL.md` 一步步做，下面的命令也由它来运行，需要你决定的地方会停下来问你，你的决定会记进 `规则.md`。

### 第 0 步：安装 Node.js（只需一次）

脚本需要 Node.js 18 或更高版本才能运行（类似 Excel 文件要装 Excel 才能打开）。

1. 打开 [nodejs.org](https://nodejs.org)，下载 **LTS（长期支持版）**，一路「下一步」装完。
2. 打开命令行（Windows：开始菜单搜「PowerShell」），输入 `node -v`，显示 `v22.x.x` 这样的版本号就装好了。

### 第 1 步：下载并配置

```bash
git clone https://github.com/slin98002-cpu/tiktok-shop-auto-listing.git
cd tiktok-shop-auto-listing
cp config.example.json config.json     # Windows 可以直接复制文件改名
```

设置密钥（只放环境变量，不要写进文件）。做图用 MindVideo 的话：`MINDVIDEO_API_KEY`。用妙手上架的话，再查出店铺、仓库和类目 ID：

```bash
# macOS / Linux
export MIAOSHOU_APP_KEY=你的appKey
export MIAOSHOU_APP_SECRET=你的appSecret
# Windows PowerShell
$env:MIAOSHOU_APP_KEY="你的appKey"; $env:MIAOSHOU_APP_SECRET="你的appSecret"

node connectors/miaoshou/lookup.cjs    # 列出店铺 ID、仓库 ID、用过的类目 ID
```

把查到的店铺 ID、仓库 ID 填进 `config.json`；想用算价器的话，把你的定价参数填进 `pricing.calc`：

```bash
node scripts/price-calc.cjs --cost 30 --weight 0.4 --packs 1,2
```

### 第 2 步：准备一条链接（不用手写 JSON）

```bash
node scripts/build-listing.cjs links/A100-01 --init
```

会生成一个链接文件夹：

```text
links/A100-01/
  链接设置.json        货源号、类目 ID、规格名、尺码表文件、包裹尺寸
  SKU表.csv            每个 SKU 一行（可以用 Excel 编辑）
  上架文案.txt         标题、描述
  图片URL对照表.csv    每张图的 URL
  主图与副图/  详情图/  规格图/
```

1. 做好图（见 [references/image-making.md](references/image-making.md)），放进三个图片文件夹（主图与副图按文件名排序，第一张是主图），再运行一次 `--init`，对照表会自动列出所有图片。
2. 把图片传到上架通道的图片空间（妙手的自动传图方法见连接器说明），把每张图的 URL 填进 `图片URL对照表.csv`。
3. 填好 `链接设置.json`、`SKU表.csv`（**售价你自己定**）、`上架文案.txt`。
4. 生成并校验：

```bash
node scripts/build-listing.cjs links/A100-01
```

缺什么、哪里填错了，会一条条用中文告诉你，改到显示「✅ 资料齐全，校验通过」。

### 第 3 步：上架（妙手连接器）

```bash
node connectors/miaoshou/listing-run.cjs links/A100-01/listing_ready.json --dry-run   # 演练，打印摘要
node connectors/miaoshou/listing-run.cjs links/A100-01/listing_ready.json             # 正式
node connectors/miaoshou/read-status.cjs links                                        # 查状态，拿 TikTok 商品 ID
```

演练会打印一份中文摘要：店铺、类目、SKU、价格区间、图片数、查重结果，核对无误再正式运行。审核通过后，到店铺后台核对一遍价格、规格和属性。

详见 [connectors/miaoshou/README.md](connectors/miaoshou/README.md)。不用妙手？看 [references/connectors.md](references/connectors.md) 接入你自己的上架通道；第 2 步的资料准备和校验不依赖任何 ERP。

## 目录

```text
SKILL.md                          # AI Agent 入口：一条龙流程总览
规则.md                           # 你拍过板的规则（第一次运行时生成，不上传 GitHub）
config.example.json               # 配置模板（含算价参数示例）
references/
  prepare.md                      # 开始前要准备的东西
  workflow.md                     # 10 步完整 SOP 与异常处理
  pricing.md                      # 定价框架与防错
  competitor-research.md          # 找竞品爆款
  image-making.md                 # 复刻做图、提示词模板、自查清单
  copywriting.md                  # 标题与描述
  listing-rules.md                # SKU、规格、价格、属性、图片、站点规则
  connectors.md                   # 插件约定 & listing_ready 字段说明
  category-examples/apparel.md    # 类目示例：服装（可选）
scripts/
  price-calc.cjs                  # 保本价 / 上架价计算
  build-listing.cjs               # 从链接文件夹生成 listing_ready.json
  check-listing.cjs               # 发布前校验（与连接器无关）
  lib.cjs                         # 公共工具
image-tools/
  mindvideo/                      # 做图示例：MindVideo gpt-image-2
connectors/
  miaoshou/                       # 妙手 ERP：lookup / listing-run / read-status / 自动传图脚本
templates/
  product-folder/                 # 商品资料文件夹模板
  规则模板.md                      # 规则.md 的空白模板
  link-folder/                    # 链接文件夹模板
  listing_ready.example.json
  batch-record.csv                # 批次台账
docs/                             # 图片资源
CHANGELOG.md  ROADMAP.md
```

## 安全

- 密钥只通过环境变量提供；`config.json`、`规则.md`、`links/`、`runs/`、`.env` 已在 `.gitignore`。更新包时注意保留你自己的 `config.json` 和 `规则.md`。
- AI Agent 不解验证码、不替你输密码。
- 竞品图只作构图参考，用自己的商品重新生成；竞品的品牌、水印、评分、价格、文字不带进你的图。

## 🔄 更新计划

当前版本：**自动上架包 v0.2.1**（一条龙版）。同一套店铺运营流程会陆续开源，详见 [ROADMAP.md](ROADMAP.md)：

- [x] 01 自动上架
- [x] 02 上架素材：竞品调研、复刻做图、自查（已并入自动上架包）
- [ ] 图片查重与复用
- [ ] 03 折扣管理：批量挂折扣、新链接自动补挂、到期提醒
- [ ] 04 店铺巡检：投流数据日报、找出需要补内容的链接
- [ ] 05 短视频发布挂车
- [ ] TikTok Shop 官方 Open API 连接器

每次更新写在 [CHANGELOG.md](CHANGELOG.md)，按语义化版本号发布 Release。

## 参与

- 遇到问题、有建议：提 Issue（附脱敏后的回执）
- 有你所在类目的经验：欢迎 PR 一份 `references/category-examples/<类目>.md`
- 接入了别的 ERP：欢迎 PR 一个连接器

## 关于作者

我是 **跨个境先**，在 TikTok Shop 经营多个站点的店铺。这个仓库里的流程都来自我自己店铺的日常运营，会持续更新。

📱 抖音：搜索「跨个境先」（抖音号：81866591836），分享 TikTok Shop 实操经验

<img src="docs/douyin-qr.jpg" alt="抖音二维码：跨个境先" width="220" />
⭐ 觉得有用欢迎 Star，有问题提 Issue

## 免责声明

本项目与 TikTok、妙手 ERP 没有官方关联。请遵守平台规则，上架前自行核对价格与商品信息；使用本项目造成的损失由使用者自行承担。

## License

MIT
