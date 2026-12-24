# weekly-report

把"每周四根据需求表写一份周报的工作"做成自动化的：**定时触发 → 读钉钉需求表 → 按规则生成带样式周报文档 → 落指定文件夹 → 单聊通知**。

四层分离：cron 管何时跑、skill 管编排与验收、generate.mjs 管实现、DWS CLI 管搬运。

## 架构

| 层 | 载体 | 说明 |
| --- | --- | --- |
| 触发 | Codex 定时任务 / 系统 cron | prompt 一句：使用 weekly-report skill 生成本周周报并通知 |
| 规则 | `.agents/skills/weekly-report/SKILL.md` | 步骤体 SOP + 自检清单 |
| 实现 | `.agents/skills/weekly-report/generate.mjs` | xlsx 解析 + docx 排版（底色/合并/红字/链接） |
| 搬运 | [DWS CLI](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) | download / doc import / chat dm |

## 依赖

- node ≥ 18
- [dws](https://github.com/DingTalk-Real-AI/dingtalk-workspace-cli) 并已 `dws auth login`

## 快速开始

### 本地演示

用仓库自带的示例表 + 示例配置跑 —— 不下载钉钉真表、不发布文档、不发任何消息，只在本地产出一个 **weekly-report.docx** 给你打开检查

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

### skill 模式/定时

用自己的真实需求表（钉钉在线表）+ config.json 跑——下载真表、发布文档、消息通知

1. skill 位于仓库 `.agents/skills/weekly-report/`（打开仓库即项目级生效）；或软链该目录到 `~/.agents/skills/` 获全局触发；真实 config.json 放同目录（不入库）
2. 手动触发：任意 Codex 会话说"根据需求表写周报"→ agent 按 SKILL.md 走流程 1-5 并逐条自检；失败即停并单聊通知原因
3. 定时触发：Codex 定时任务新建 cron，每周四 10:00，prompt：`使用 weekly-report skill 生成本周周报并通知；任一步失败把原因单聊发给我。`（运行日 Mac 需醒着；合盖睡眠可唤醒补跑）
4. 失败时 agent 会诊断（鉴权过期/表结构漂移/回执不符）并单聊通知你，并按 skill 做回执验证与重名校验

## 仓库内容

核心资产都在 `.agents/skills/weekly-report/`，整个目录拷走即生效：

| 文件 | 作用 |
| --- | --- |
| `SKILL.md` | agent 编排 SOP：范围与边界、执行流程 1-5、解析要点、自检清单 |
| `generate.mjs` | 唯一代码实现：xlsx 解析 + docx 排版（底色/合并/红字/链接） |
| `config.example.json` | 示例配置；拷为 config.json 填真值（config.json 不入库） |
| `config配置说明.md` | config 逐字段说明：必填与否、空值语义、获取方式 |
| `需求表示例.xlsx` | 脱敏示例需求表，供本地干跑验证 |
| `readme.md` | skill 定位与写作原则补记（SKILL 只写约束，不复述行为） |

- 仓库根 `README.md`（本文件）讲"仓库怎么用"，`LICENSE` 为 MIT
- 真实配置与真实需求表**只存在于使用者本机**，本仓库不含任何真实 ID/人员信息

## 产物目录 .run

```
~/Desktop/ai/weekly-report/.run/
├── weekly-report.docx   ← 周报模具（就是它）可以在这里看到生成的周报结果
├── title.txt            ← 文档名单行
├── inquiries.json       ← 追问清单（无追问时为空数组）
├── requirements.xlsx    ← 你拷进去的示例表
├── config.json          ← 你拷进去的示例配置
├── generate.mjs         ← 你拷进去的实现
├── existing.json        ← 步骤4.1 列表回执（跑完整 skill 流程才产生）
├── verify.json          ← 步骤4.4 回执验证（跑完整 skill 流程才产生）
└── err.log              ← 各命令 stderr 日志（跑完整 skill 流程才产生）
```

## 亮点

1. 当接收时间、状态为空时，裁决为：不失败、留空、反向追问负责人


## 遇到的问题

### 沙箱和 dws 配置不可写的冲突

在 codex 的 config.toml 中配置沙箱只读
```
[sandbox_workspace_write]
    network_access = true

writable_roots = [
  "/Users/a211026/.dws",
  "/Users/a211026/Desktop/ai/weekly-report/.agents",
  "/Users/a211026/Library/Application Support/Qodex/codex/automations/8aaa7386-9975-49f5-a06a-74deed9c7635"
]
```

### dws经常登录失败

问题原因：
1. 登录态本身短命：虽然登录态本身（refresh token）有效期到 2027-01-23，但是 access token 只有 2 小时的寿命；

正常机制是 access token 到期时用 refresh token 自动续期、顺便轮换，用户全程无感；但还有原因2

2. 任务在沙箱执行：定时任务跑在 Codex 沙箱里，续期要把新 token 写回 ~/Library/Application Support/dws-cli，沙箱写不了，于是自动续期每次都失败。


如何解决：
1. 在 config.toml 的 writable_roots 里补一行 "/Users/a211026/Library/Application Support/dws-cli"

效果：
1. token有效期有30天
2. 30 天内可自动续期，周任务每周四续一次、续期写回 .dws-home 不再被沙箱拦 → 理论上可长期无人值守；唯一残留风险是连续 30 天无成功运行，届时前置检查会明确提示重登。

## 许可

MIT

