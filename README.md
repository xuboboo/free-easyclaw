# free-easyclaw

Windows 本地 [Magpie 供应商插件](https://usemagpie.ai/docs/zh/plugins)。选择 `easyclaw-local/auto` 后，插件通过 EasyClaw 桌面端的 CLI 发送文本对话。

默认顺序为 DeepSeek V4 Flash → GLM 5.3 Flash → MiMo V2.6 Flash。识别到额度或限流错误时，插件跳过该模型 60 秒。全部不可用时返回 HTTP 429。冷却状态保存在插件进程内。

三个模型使用当前 EasyClaw 账号，可能共享额度或消耗付费余额。插件无法指定免费或付费套餐，也不会增加账号额度。

## 安装

需要 Windows、Node.js（已测试 v24）、运行中的 EasyClaw 和 Magpie。请确认 `magpie` 在 PATH 中，本机 EasyClaw 使用回环地址和令牌认证，且账号可访问上述模型。

在仓库目录中运行 PowerShell 命令。第一步会在用户目录的 .easyclaw 下生成配置草稿。第二步会备份原配置并添加三个禁用工具的独立 Agent。已有同名 Agent 会被保留，请先检查是否冲突。

```powershell
node setup.mjs
node setup.mjs --apply
magpie plugin add .\index.mjs
'local' | magpie plugin login easyclaw-local
magpie provider test easyclaw-local
```

登录值 local 是占位符。请保持 EasyClaw 运行并保留插件目录。在 Magpie 中为需要的 Agent 选择 EasyClaw Local 下的 auto。

## 使用限制与测试

- 支持携带可选工具列表、工具历史的文本对话。不会执行外部工具，强制工具调用和图片请求返回 400。插件不设请求体积、输出缓冲或硬编码上下文上限，也不截断消息；上下文与输出额度直接采用 EasyClaw 配置中的原生 `contextWindow` / `maxTokens`，实际处理能力由 EasyClaw 与上游模型决定。上游错误会原样透出（413 仍按 413 返回）。流式请求直接转发 EasyClaw 网关 `agent` 事件的真实增量 `delta`，TTFT 反映首 token 到达时间；若上游只给整段结果，则相应只有一次输出。
- 每次请求使用独立会话。插件直连本机 EasyClaw 网关的 WebSocket 接口（复用回环令牌并在 `~/.easyclaw/magpie-device-identity.json` 保存本地 ed25519 设备身份），免去每次请求启动桌面端 CLI 的约 4 秒开销；若直连不可用，则回退到 CLI（长输入经标准输入传递）。
- `node test.mjs` 离线模拟切换和错误处理。`node smoke.mjs` 会实际请求两个备用模型。后者和 Magpie 供应商测试可能消耗额度。

## 卸载

在 Magpie 插件页移除本地插件。在 EasyClaw 配置的 agents.list 中仅移除安装时新增的 magpie-local、magpie-glm 和 magpie-mimo。备份名为 easyclaw.json.before-magpie-加时间戳，恢复前请核对后续改动。
## 模型刷新和独立思考档位

在供应商 EasyClaw Local 中点“重新获取模型”，插件重新读取本机 EasyClaw 配置。模型清单不代表账号有权使用全部模型。每个模型只列一次，另有 auto。Magpie 默认只向 Agent 展示前 24 项，可在供应商页面勾选更多。以下命令会用当前全部模型替换已选列表，也可能同步到 WorkBuddy。以后新增模型需重新勾选。

```powershell
magpie provider refresh easyclaw-local
$ids = @('auto') + @((Get-Content "$HOME/.easyclaw/easyclaw.json" -Raw -Encoding utf8 | ConvertFrom-Json).models.providers.easyclaw.models.id)
if ($ids.Count -gt 1) { magpie provider models easyclaw-local @ids }
```

在支持推理强度的 Agent 页选择具体模型后，单独设置思考档位。none 映射到 EasyClaw 的 off。仅支持 adaptive 的模型沿用自适应设置。也可在请求中传 reasoning_effort 或 reasoning.effort。旧版带双连字符的模型 ID 仍由插件解析，建议迁移到普通 ID。

手动模式固定模型，额度不足时返回错误。auto 使用三个预设模型各自的默认思考设置。

## 额度

账号刷新时读取 EasyClaw 网关 usage.status。若返回 EasyClaw 的用量窗口，则显示已用百分比。否则显示套餐余额未知和三个插件 Agent 今日留存的本地会话统计，包括测试调用。输入、输出 token 并非扣费或剩余额度。可用 magpie quota refresh easyclaw-local 检查。
