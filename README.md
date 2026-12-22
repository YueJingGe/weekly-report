# weekly-report

把"每周从需求表写周报"做成全自动：**定时触发 → 读钉钉需求表 → 按规则生成带样式周报文档 → 落指定文件夹 → 单聊通知**。
四层分离：cron 管何时跑、skill 管编排与验收、generate.mjs 管实现、DWS CLI 管搬运。

## 架构

| 层 | 载体 | 说明 |
| --- | --- | --- |
| 触发 | Codex 定时任务 / 系统 cron | prompt 一句：使用 weekly-report skill 生成本周周报并通知 |
| 规则 | `.agents/skills/weekly-report/SKILL.md` | 步骤体 SOP + 自检清单 |
| 实现 | `.agents/skills/weekly-report/generate.mjs` | xlsx 解析 + docx 排版（底色/合并/红字/链接） |
| 搬运 | [DWS CLI](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) | download / doc import / chat dm |

## 快速开始

0. 依赖：node ≥ 18、[dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) 并已 `dws auth login`
1. `cp .agents/skills/weekly-report/config.example.json .agents/skills/weekly-report/config.json` 并填写（**config.json 不入库**）
2. 使用 skill 模式：clone 后直接用 Codex 打开本仓库当项目，skill 即项目级生效（位于 `.agents/skills/weekly-report/`）；或把该目录软链/拷贝到 `~/.agents/skills/` 获得全局触发。先 `cp .agents/skills/weekly-report/config.example.json .agents/skills/weekly-report/config.json` 填真值，再对 agent 说"根据需求表写周报"或挂定时任务（定时"运行于"选本仓库项目）

## 仓库内容

- `.agents/skills/weekly-report/config.example.json` / `需求表示例.xlsx`：示例配置与脱敏示例表（静态产物，随 skill 目录一起拷贝，直接使用）
- `周报自动化实践-掘金稿.md`：实践全文（含图片占位）
- 真实配置与真实需求表**只存在于使用者本机**，本仓库不含任何真实 ID/人员信息

## 运行

### 本地演示

用仓库自带的示例表 + 示例配置跑 ` generate.mjs` 这一段——不下载钉钉真表、不发布文档、不发任何消息，只在本地产出一个 weekly-report.docx 给你打开检查

```
cd ~/Desktop/ai/weekly-report
mkdir -p .run && cd .run
cp ../.agents/skills/weekly-report/{generate.mjs,config.example.json,需求表示例.xlsx} .
mv config.example.json config.json && mv 需求表示例.xlsx requirements.xlsx
node generate.mjs
```

得到结果：

```
本地模具已生成（尚未发布到钉钉）（12月17日至12月24日周报；周块=12月17日至12月24日；N=1 M=1 K=2；周块原始行=7；追问=0）
```

产物目录：

```
~/Desktop/ai/weekly-report/.run/
├── weekly-report.docx   ← 周报模具（就是它）可以在这里看到生成的周报结果
├── title.txt            ← 文档名单行
├── inquiries.json       ← 追问清单（本次为空数组）
├── requirements.xlsx    ← 你拷进去的示例表
├── config.json          ← 你拷进去的示例配置
└── generate.mjs
```
### skill 模式/定时

生产推荐：agent 编排，带失败兜底与自检。

1. skill 位于仓库 `.agents/skills/weekly-report/`（打开仓库即项目级生效）；或软链该目录到 `~/.agents/skills/` 获全局触发；真实 config.json 放同目录（不入库）
2. 手动触发：任意 Codex 会话说"根据需求表写周报"→ agent 按 SKILL.md 走流程 1-5 并逐条自检；失败即停并单聊通知原因
3. 定时触发：Codex 定时任务新建 cron，每周四 10:00，prompt：`使用 weekly-report skill 生成本周周报并通知；任一步失败把原因单聊发给我。`（运行日 Mac 需醒着；合盖睡眠可唤醒补跑）
4. 失败时 agent 会诊断（鉴权过期/表结构漂移/回执不符）并单聊通知你，并按 skill 做回执验证与重名校验

## 许可

MIT

