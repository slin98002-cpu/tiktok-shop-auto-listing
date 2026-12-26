# 做图工具插件

> **有些 Agent 自带生图功能，优先直接用**（只消耗 token）。下面的插件是给没有自带生图、或者想用指定生图模型的情况准备的。

做图工具负责一件事：**一张竞品参考图 + 若干张我们自己的商品底图 + 提示词 → 一张新图**。怎么用它见 `references/image-making.md`。

## 自带示例：MindVideo（gpt-image-2）

```bash
# macOS / Linux
export MINDVIDEO_API_KEY=你的key
# Windows PowerShell
$env:MINDVIDEO_API_KEY="你的key"

node image-tools/mindvideo/generate.cjs 任务.json
```

`任务.json` 格式见 `job.example.json`，可以一次写多个任务（数组），按顺序生成：

| 字段 | 说明 |
| --- | --- |
| `tag` | 任务名，只用英文、数字、下划线。生成成功后同一个 tag 再跑会跳过，不重复扣费；要重做就换 tag（如加 `_v2`） |
| `prompt` | 提示词，模板见 `references/image-making.md` |
| `images` | 第 1 张竞品参考图（网址），后面是我们对应变体的底图（本地路径或网址）。本地图建议先缩到长边 1600 px |
| `size` | 比例，跟参考图一致，如 `3:4`、`1:1` |
| `resolution` | 分辨率，如 `1k` |
| `outDir` | 输出文件夹 |

输出：`<tag>_1.png` 和 `<tag>_record.json`（提示词、输入、结果网址、费用）。结果网址可以直接拿去传图。

注意：
- 请求必须带浏览器 User-Agent（脚本已带），否则会被 Cloudflare 拦（403 / 1010）。
- 幂等键只能用英文字符（脚本用 tag 生成）。
- 余额不足返回 402，脚本会停下提示充值，不会扣费。
- 部分网络环境下载不了结果图，结果网址仍会记在 record 里。

## 接入别的做图工具

新建 `image-tools/<名字>/generate.cjs`，满足：

1. 输入同样格式的 `任务.json`。
2. 同一个 `tag` 成功过就跳过；提交后先把任务号写进 record，断线能接着查，不重复提交。
3. 输出 `<tag>_1.png`（能下载时）和 `<tag>_record.json`（至少有 `prompt`、`images`、`urls`）。
4. 密钥只从环境变量读取。

欢迎 PR。
