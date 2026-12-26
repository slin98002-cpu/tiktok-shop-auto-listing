# 妙手 ERP 连接器

用 [妙手 ERP](https://erp.91miaoshou.com) 的开放 API，把 `listing_ready.json` 建品并发布到 TikTok Shop。

> 这是可选插件。不用妙手的卖家可以只用核心流程和校验，或者参考 `references/connectors.md` 接入自己的上架通道。

## 需要准备

- 妙手 ERP 账号，已授权目标 TikTok Shop 店铺
- 妙手开放平台的 appKey / appSecret
- Node.js 18+

```bash
# macOS / Linux
export MIAOSHOU_APP_KEY=你的appKey
export MIAOSHOU_APP_SECRET=你的appSecret
# Windows PowerShell
$env:MIAOSHOU_APP_KEY="你的appKey"; $env:MIAOSHOU_APP_SECRET="你的appSecret"
```

`config.json` 里的 `miaoshou` 段：

| 字段 | 说明 |
| --- | --- |
| `shopId` | 妙手里的店铺 ID（不是 TikTok 的店铺 ID） |
| `warehouseId` | 该店铺的发货仓库 ID |
| `toCnyRate` | 站点币种 → 人民币汇率，用来填妙手公共采集箱的货源价（CNY） |
| `toCnyRateDate` | 汇率日期，留作记录 |
| `dedupeScanPages` | 查重时往前翻多少页发布记录（每页 20 条，默认 30） |
| `statusScanPages` | 查状态时往前翻多少页（默认 30） |

## 用法

```bash
# 查店铺 ID、仓库 ID、用过的类目 ID（新店铺没发布过商品时用 --shop 店铺ID）
node connectors/miaoshou/lookup.cjs
# 演练：只生成 box_plan.json，不写入
node connectors/miaoshou/listing-run.cjs links/<链接文件夹>/listing_ready.json --dry-run
# 正式
node connectors/miaoshou/listing-run.cjs links/<链接文件夹>/listing_ready.json
# 有意给同款上多条同标题链接时（不推荐，建议换标题）
node connectors/miaoshou/listing-run.cjs links/<链接文件夹>/listing_ready.json --allow-same-title
# 查发布状态
node connectors/miaoshou/read-status.cjs links
```

## 传图（自动）

妙手开放 API **不支持传图**，图片在妙手网页的图片空间上传。由 AI Agent 操作已登录的浏览器自动完成，不让用户手动选文件。

1. 打开图片空间：在妙手顶部「快速搜索功能」框输入「图片空间」→ 选「图片管理」（地址 `/picture/index`）。按文字找按钮再点，不要按坐标点，容易点错菜单。
2. **有公开网址的图**（做图工具生成的结果）：「上传图片 → 使用网络图片」，一行一个网址批量贴入，妙手服务器自己去抓。上传后图片名 = 网址里的文件名，靠它对应回本地图。
3. **本地加工过的图**（没有公开网址）：用 `browser/upload-local-files.js`。在页面里把图片做成文件（例如 canvas 画好后转成 File），运行 `msArmLocalUpload(files)`，再点「上传图片 → 本地上传」，脚本把文件直接交给上传控件，不弹系统选择框。
   - 小技巧：妙手图片地址允许网页读取，可以先用网络图片传原图，再在页面 canvas 里叠上本地修好的小块，生成新图后上传。
4. **取回地址**：用 `browser/search-pictures.js`，`await msSearchPictures('文件名关键字')` 返回每张图的标题、宽高、地址。核对**张数和宽高**，填进 `图片URL对照表.csv`。
5. 文件名加唯一前缀（如 `US7_1226_A100_G01`），避免和旧图混。
6. 空间不够时先问用户再删旧图：被在售商品用着的图删了，商品会缺图。

## 签名

- 根域名 `https://openapi-erp.91miaoshou.com`，路径前缀 `/open/v1/product/`，只用 POST
- 请求头：`Content-Type: application/json`、`x-app-key`、`x-timestamp`（秒）、`x-sign`
- `x-sign = HMAC-SHA256(secret, secret + path + timestamp + appKey + bodyJson + secret)`，小写 hex
- **bodyJson 必须与实际发送的字节完全一致**

## 接口链路

| # | endpoint（接在前缀后） | 说明 |
| --- | --- | --- |
| 0 | `collect_box/tiktok/collect_box/get_category_metadata` | 读该店该类目的属性与必填规则 |
| 1 | `common_collect_box/common_collect_box/add_common_collect_box_detail` | 建公共采集箱，返回 `commonCollectBoxDetailId` |
| 2 | `common_collect_box/common_collect_box/claimed` | 认领到 TikTok 平台，返回 TikTok `detailId` |
| 3 | `collect_box/tiktok/collect_box/claim_to_shop` | 认领到目标店铺 |
| 4 | `collect_box/tiktok/collect_box/get_shop_collect_item_info` | 读店铺草稿，取 `ossMd5` 和 SKU |
| 5 | `collect_box/tiktok/collect_box/save_shop_collect_item_info` | 写回售价（站点币种）、货源价（CNY）、库存仓库映射、类目、属性、尺码图 |
| 6 | 再调第 4 步 | 回读核对 |
| 7 | `collect_box/tiktok/collect_box/save_move_collect_task` | 提交发布（成功只代表任务已提交） |
| 8 | `collect_box/tiktok/move_collect/search_move_collect_list` | 查发布记录；`platformItemId` 就是 TikTok 商品 ID；pageSize 最大 20 |

## 查重是怎么做的

1. 本地：链接目录里已有 `publish_response.json`，只续跑、核验，不再提交。
2. 货源号：用 `listing_ready.key` 作为货源号（`sourceItemId`）查妙手发布记录。
3. 同店铺 + 同标题：往前翻最近的发布记录比对，查到就停。

为什么要第 3 步：**妙手有时会把你传的货源号换成它自己生成的编号**（实测遇到过），只靠货源号查会漏。另外，发布记录接口**只支持按货源号筛选**，按店铺、标题、商品 ID 筛选都会被忽略，所以只能往前翻页比对。翻页越多越慢（约 1.5 秒一页），店铺发布量大时可以调大 `dedupeScanPages`。

## 已知限制

- 目前只支持 **2 个规格维度**（如 Color + Size）。
- 商品 ID（`platformItemId`）是 19 位数字，`client.cjs` 解析时自动转成字符串，自己写代码时也要当字符串处理。
- 目前在**美区**实测过。其他站点能不能用、字段是否一致，取决于妙手对该站点的支持和你账号的授权：第一次用某个站点，先 `--dry-run`，再单条试上架。
- 类目属性 `productAttributes` 的格式以 `get_shop_collect_item_info` 回读为准。
- 品牌要用目标店铺、类目下已授权的品牌 ID。
- 限流返回 `accountApiQpsRateLimit` 时自动等待重试；正常请求间隔约 1.2 秒。
- 接口和字段可能随妙手版本变化，发现不一致欢迎附上脱敏回执提 Issue。

本项目与妙手 ERP 没有官方关联。
