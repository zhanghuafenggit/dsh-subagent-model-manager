# 子智能体模型管理 · DSH Subagent Model Manager

[English guide](#english-guide)

让本地子智能体在重复派工时跟随主会话，或固定使用指定服务商的模型。也可以让审查任务单独用一个模型，其余任务继续跟随主会话。

适用于 DeepSeek Harness（DSH），安装包声明的版本范围为 `>=0.3.0-rc.3 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`。设置页曾在 0.3.0-rc.4 的隔离配置中验证。

DSH 从 0.4.0-alpha.1 起的 0.4 预览版和正式版均在范围内。已用 0.4.0-rc.1 的加载器验证版本判断，后续版本仍需留意宿主接口变化。升级插件后请等任务结束，再完全退出并重启 DSH。

![按子会话和任务关键词选择模型及推理强度，图中为示例数据](https://raw.githubusercontent.com/zhanghuafenggit/dsh-subagent-model-manager/main/docs/rules.png)

## 安装与首次设置

等当前任务结束，打开 DSH 的「插件」安装入口，在「包名或地址」粘贴以下 v1.1.3 安装包直链并确认安装。

```text
https://github.com/zhanghuafenggit/dsh-subagent-model-manager/releases/download/v1.1.3/dsh-subagent-model-manager-1.1.3.tgz
```

也可从源码安装。下载并解压仓库，在包含 `package.json` 的目录执行 `npm ci --ignore-scripts`，将该目录的绝对路径填入安装入口。安装后请保留该目录。

进入「插件 → 内置插件配置 → 子智能体模型管理」，也可以打开「已安装插件」下同名插件的配置区。选择「固定模型」后，从「服务商与模型」选择渠道和模型，再选「推理强度」并保存。档位按模型目录提供，目录变化时可点「刷新目录」。界面跟随 DSH 主题。首次安装保留 DSH 原有设置。插件不会主动创建子任务，也不会开启团队协作。

| 模式 | 行为 |
| --- | --- |
| 持续跟随主智能体 | 跟随所属主会话的服务商和模型。适用于切换主模型后继续派工给旧子智能体 |
| 仅创建时继承 | 新建时复制直接父智能体的选择，后续可以单独调整 |
| 固定模型 | 从 DSH 目录选择服务商和模型。同名模型按服务商区分 |
| 使用 DSH 原有设置 | 停止接管，保留各会话当前选择 |

推理强度可跟随、使用模型默认值或选指定档位。策略对本机该配置中的子智能体生效，不改主会话模型。已发出的请求继续使用原模型，后续选择在下一次取用模型时生效。不会批量改写休眠会话。改回原有设置或卸载不会回滚已保存的选择。

## 按子智能体或任务类型指定模型

进入「子智能体模型管理」，选择持续跟随、仅创建时继承或固定模型，再到「模型覆盖规则」添加。使用 DSH 原有设置时所有覆盖暂停，保存的规则保留。升级时不会自动添加任何规则。

1. **单个子智能体**。从下拉列表选择已加载的本地子任务，或输入子会话 ID。列表也包含已加载会话目录里的可继续任务。多个同名任务按 ID 区分，子任务重新创建后 ID 会变。列表为空时可在派发后点「刷新列表」。
2. **任务类型**。输入关键词，例如「审查，review」或「测试,test」。用中英文逗号分隔，忽略大小写。只对创建时的短描述、子智能体名称末段和预设名做子串匹配，不会读取消息正文进行分类。复用旧子任务时，新的消息不会改变最初的任务描述。
3. 为每条规则选择服务商、模型和推理强度。所有固定模型和覆盖规则共用一个不可用处理方式，选好后点击「保存」。最多 50 条规则，每个子会话 ID 只能配置一次。先匹配精确子会话 ID，再从上到下用第一条命中的任务规则，其余按页面顶部的策略处理。删除覆盖后，持续跟随或全局固定会重新接管。仅创建时继承的旧会话保留上次选择。

任务关键词规则适用于当前配置的所有主会话，建议使用明确的关键词。跨渠道切换可能把子会话历史发往另一个服务商并按其价格计费。已发出的请求不会被重发。成员列表接口仅向通过 DSH 鉴权的客户端返回子会话 ID、名称或短描述、主会话 ID 和状态，不返回任务正文。

## 固定模型不可用时

首次选择固定模型时，在同一页选好异常处理方式再保存。

- **停止子任务**（预选）会阻止受影响的子请求并提示原因，其他任务照常进行。
- **自动跟随主模型**会在已知不可用时改用所属主会话的模型和推理强度。切换渠道可能将子会话历史交给另一服务商并产生费用。无法确定主模型、主模型也已知不可用或本步已锁定其他选择时停止，按提示继续子任务。

插件核对模型目录和调用配置，最多等待 5 秒，不发送试探对话。通过结果缓存 30 秒，异常缓存 60 秒。实际鉴权、额度、限流或网络错误可能到请求时才暴露。已发出的失败请求不会自动重发，识别到错误后下次派工按所选策略处理。缓存过期后重新检查。设置页展示最近 5 分钟内最后一条异常或回退，状态按当前 DSH 服务共享。

## 隐私和开发

插件复用 DSH 已配置的服务商，无需在插件里填写密钥。成员和状态接口均要求 DSH 身份验证。共用 DSH 服务时，其他已登录的客户端也可能看到任务短描述和最近的异常。请避免在任务名称或短描述中填写敏感信息。插件的路由事件日志包含模型标识、处理方式和简要原因，不附带对话、凭据或原始服务商错误。

使用 Node.js 24，在源码目录执行 `npm ci --ignore-scripts`、`npm test` 和 `npm run release`。市场提交步骤见 [PUBLISH.md](https://github.com/zhanghuafenggit/dsh-subagent-model-manager/blob/main/PUBLISH.md)。

## 故障恢复

启用任务规则时，如果无法确认子任务身份，插件会暂停该请求。信息恢复后再继续。若固定模型和回退模型都失败，已知异常期间不会继续回退到同一失败模型。规则损坏时点击重置规则，核对全局策略和渠道后再保存。保存前可放弃修改。

## English guide

Choose how local DeepSeek Harness (DSH) subagents select a provider, model and reasoning effort. For example, you can pin review tasks to one model while other subagents follow the main session. The plugin does not create tasks, enable teams or change the main model.

### Install and configure

The package declares DSH `>=0.3.0-rc.3 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`. The settings page was checked in an isolated 0.3.0-rc.4 configuration.

The range includes 0.4 prereleases from 0.4.0-alpha.1 and stable 0.4 releases. The version check was verified with the 0.4.0-rc.1 loader. Later releases may change host APIs. After upgrading, wait for active tasks to finish, then quit and restart DSH.

1. Wait for active tasks to finish. Open the plugin installer in DSH and paste the [v1.1.3 package URL](https://github.com/zhanghuafenggit/dsh-subagent-model-manager/releases/download/v1.1.3/dsh-subagent-model-manager-1.1.3.tgz) into the package name or address field. Confirm installation.
2. Open **Subagent Model Manager** in the installed plugin details or built-in plugin settings. The initial policy preserves existing DSH settings.
3. Choose a policy and a reasoning effort. For **Fixed model**, select a provider and model from the DSH catalog. Check the provider when two entries share a model name. Choose how to handle unavailable models and click **Save**.

| Model policy | Effect |
| --- | --- |
| DSH settings | DSH and the delegation tool choose the model. Saved overrides are paused. |
| Follow the main agent | Subsequent calls follow the owning main session, including when you reuse a subagent. |
| Inherit at creation | New subagents inherit their immediate parent's selection once. You can change it later. |
| Fixed model | Use the selected provider and model independently of the main session. |

Reasoning effort can follow the source agent, use the model default or use a listed level. Refresh the catalog if the available levels change. Changes leave in-flight requests alone. Dormant sessions are not rewritten in bulk. Switching back to **DSH settings** or uninstalling leaves saved model selections in place.

### Model overrides

Choose an active policy and open **Model overrides**. Set a provider, model and reasoning effort per rule, then save. Up to 50 rules apply across the current DSH configuration.

1. **Exact subagent session ID** wins. Pick a loaded or resumable local subagent or enter its ID. Refresh the list after delegation. Each ID can appear once. Recreating a task gives it a new ID.
2. **First matching task rule** wins next. Enter comma-separated keywords such as `review,audit`. Any case-insensitive substring match in the initial short description, final name segment or preset name counts. Follow-up messages do not reclassify a task.
3. **Model policy** applies to all remaining tasks. Removing an override under **Inherit at creation** leaves an existing subagent's last selection in place.

### Failures and recovery

Fixed models and overrides share one failure policy. **Stop the subagent** blocks the affected request by default. **Follow the main model automatically** uses the owning main session's model and effort when the target is known to be unavailable. If the main selection is unknown or also known to be unavailable, the request stops. If DSH already selected a different model for this step, resume the task when prompted.

Checks use catalog and call configuration metadata, wait up to five seconds and send no test prompt. Successes are cached for 30 seconds and failures for 60 seconds. Authentication, quota, rate limits or network issues may surface only during a real call. The plugin never automatically resends a failed request. Recognized errors inform later routing decisions.

If task metadata cannot be verified for keyword matching, resume once it becomes available. For corrupt rules, use **Reset all rules**, review the policy and save. **Discard** preserves the original rules before saving.

### Privacy and costs

Switching providers, including automatic fallback, may send subagent history to a different provider and incur different charges. The plugin uses providers configured in DSH and needs no separate API key. Keyword matching excludes message bodies.

Authenticated clients on the same DSH service can access member metadata (session IDs, names or short labels, main session IDs and status) and the latest issue or fallback from the past five minutes. Keep sensitive information out of labels. Routing event logs include model identifiers, actions and brief reasons, without prompts, credentials or raw provider errors.

### Development

With Node.js 24, run `npm ci --ignore-scripts` in the source directory. For a local install, enter the absolute path of that directory in DSH and keep it available. Run `npm test` for tests and `npm run release` to generate release files locally. See [PUBLISH.md](https://github.com/zhanghuafenggit/dsh-subagent-model-manager/blob/main/PUBLISH.md) for submission steps in Chinese.

## 许可 / License

[MIT](LICENSE)
