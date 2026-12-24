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

- 仅支持文本，暂不支持图片和外部工具调用。输入序列化后最多 14000 个 UTF-16 代码单元。流式接口在收到完整回复后一次返回。
- 每次请求使用独立会话。对话会作为命令行参数传入桌面客户端，可能出现在本机进程信息或会话记录中，避免提交敏感内容。
- `node test.mjs` 离线模拟切换和错误处理。`node smoke.mjs` 会实际请求两个备用模型。后者和 Magpie 供应商测试可能消耗额度。

## 卸载

在 Magpie 插件页移除本地插件。在 EasyClaw 配置的 agents.list 中仅移除安装时新增的 magpie-local、magpie-glm 和 magpie-mimo。备份名为 easyclaw.json.before-magpie-加时间戳，恢复前请核对后续改动。
