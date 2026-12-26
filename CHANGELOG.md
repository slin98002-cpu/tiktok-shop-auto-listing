# 更新记录

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [未发布]

- 持续整理中，见 ROADMAP.md

## [0.2.1] - 2026-12-26

### 新增

- `规则.md`：记录用户拍过板的决定，默认放在 skill 文件夹里。第一次跑边做边定规则，之后一句话跑到上架结束；规则没覆盖的才问，问完补进去。模板 `templates/规则模板.md`，不上传 GitHub
- README 开头加「写在前面」：给卖家本人看的说明（交给 AI Agent 用、真实上架案例、要准备什么、不会做什么）

### 改动

- 做图：优先用 Agent 自带的生图功能，没有再接第三方接口
- 上架通道：写明为什么要用 ERP / 官方接口，不让 Agent 在商家后台模拟点击批量上架
- 算价示例、商品资料示例换成虚构数字

## [0.2.0] - 2026-12-26

一条龙版：按一次完整的真实上架（从原始资料到在售）重写。

### 新增

- 流程扩展为 10 步：资料核对 → 算价 → 找竞品 → 做主副图 → 规格图 → 文案与 SKU 表 → 自动传图 → 生成数据与演练 → 上架回读 → 审核与归档
- `references/prepare.md`：开始前要准备的商品资料、做图工具、上架通道
- `references/pricing.md` + `scripts/price-calc.cjs`：按你自己的参数算保本价和上架价，多件装按实际件数算
- `references/competitor-research.md`：找相似款爆款，参考数随链接数增加，搜索放慢像真人
- `references/image-making.md`：逐张复刻竞品构图、提示词模板、对照底图自查清单、常见错误和修法
- `references/copywriting.md`：标题与描述逐词有依据
- `image-tools/`：做图工具插件约定 + MindVideo 示例（同一任务不重复扣费，断线可续查）
- 妙手自动传图：网络图片批量导入、页面内上传本地图（`connectors/miaoshou/browser/`），自动取回地址
- `templates/product-folder/`：商品资料文件夹模板
- 服装类目示例补充：主色副色的多件装配色、图上件数标识、做图常见错

### 修复

- `build-listing`：同一张图缺地址只报一次（以前按 SKU 行重复报，一条链接能刷出上百条）；图片地址没填齐时不再报连带的尺码表位置错误
- 妙手 `client.cjs`：19 位商品 ID 解析时自动转字符串，避免末几位被改掉
- `read-status`：链接文件夹里的 config.json 也能找到

## [0.1.0] - 2026-12-25

首个公开版本：自动上架包。

### 新增

- `SKILL.md`：AI 助手入口，流程总览与五道硬闸门
- `references/workflow.md`：从素材到线上核验、归档的完整 SOP
- `references/listing-rules.md`：通用规则（link_key、Seller SKU、规格、价格防错、类目属性、图片、标题、站点币种）
- `references/connectors.md`：连接器约定与 `listing_ready.json` 字段说明
- `references/category-examples/apparel.md`：服装类目示例
- `scripts/build-listing.cjs`：从链接文件夹（SKU 表、文案、图片 URL 对照表）自动生成 `listing_ready.json`，兼容 Excel 存的 GBK 编码 CSV
- `scripts/check-listing.cjs`：发布前校验，规则可在 config 中配置；出错只显示一行中文提示
- `connectors/miaoshou/lookup.cjs`：查店铺 ID、仓库 ID、用过的类目 ID
- 妙手连接器演练模式打印中文摘要；上架前自动回读确认店铺和仓库
- README：Node.js 安装说明、交给 AI 助手使用的说明
- `connectors/miaoshou/`：妙手 ERP 连接器（建品到发布、回读核对、状态汇总，支持 `--dry-run`，可安全重跑）
- 模板：`listing_ready`、SKU 表、上架文案、批次台账
- 妙手连接器三道查重：本地回执、货源号、同店铺同标题（应对妙手改写货源号的情况）
