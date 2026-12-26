# 插件：上架通道与做图工具

核心流程与校验不依赖任何 ERP 或做图工具。两类可替换的插件：

- **上架通道**：`connectors/<名字>/`，负责建品、发布、查状态。
- **做图工具**：`image-tools/<名字>/`，负责「参考图 + 商品图 → 新图」，约定见 `image-tools/README.md`。

## 上架通道

核心流程与校验不依赖任何 ERP。真正调用接口建品、发布的部分放在 `connectors/<名字>/`，每个连接器是一个可选插件。

| 连接器 | 状态 | 说明 |
| --- | --- | --- |
| `miaoshou` 妙手 ERP | ✅ 可用（目前在美区实测，其他站点见连接器说明） | 用妙手开放 API 建品到发布 |
| TikTok Shop 官方 Open API | 📝 计划中 | 不依赖 ERP，需要在合作伙伴中心建应用 |
| 其他 ERP | 欢迎 PR | |

## 连接器约定

每个连接器目录至少包含：

| 文件 | 作用 |
| --- | --- |
| `README.md` | 需要什么账号和权限、环境变量、接口链路、已知限制 |
| `listing-run.cjs` | 输入一个 `listing_ready.json`，完成建品到提交发布；支持 `--dry-run` |
| `read-status.cjs` | 汇总已提交链接的发布状态和 TikTok 商品 ID |
| `lookup.cjs`（建议） | 查店铺 ID、仓库 ID、类目 ID |
| 传图说明（建议） | 怎么把图片自动传到该通道的图片空间、怎么取回地址 |

必须遵守：

1. 运行前调用 `scripts/check-listing.cjs` 的 `check()`，有错误就停。
2. 用 `listing_ready.key` 作为货源号查重，已有发布记录就停。
3. 写步骤用 `scripts/lib.cjs` 的 `makeStep()`：每步保存请求和回执，有请求无回执时拒绝重发。
4. 保存后回读，逐 SKU 核对价格、库存、图片、类目。
5. 密钥只从环境变量读取。
6. 平台商品 ID 当字符串处理。
7. 输出提醒：提交成功 ≠ 已上架。

## listing_ready.json（连接器的统一输入）

见 `templates/listing_ready.example.json`。主要字段：

| 字段 | 说明 |
| --- | --- |
| `key` | link_key，唯一货源号 |
| `site` / `currency` | 可覆盖 config 的站点与币种 |
| `categoryId` | 平台类目 ID |
| `title` / `description` | 标题、描述 |
| `gallery` | 主图与副图 URL，第一张为主图 |
| `sizeChartIndex` | 尺码表在 gallery 里的位置（没有就省略） |
| `details` | 详情图 URL |
| `variantProps` | 规格维度名，1–2 个，如 `["Color","Size"]` |
| `skus[]` | `options`（规格值）、`sellerSku`、`image`、`price`、`stock`、`weightKg`，可选 `packCount`、`isLead` |
| `productAttributes` | 类目属性，格式以连接器回读为准 |
| `brandId` | 品牌 ID（需要时） |
| `package` | 包裹重量与尺寸 |
