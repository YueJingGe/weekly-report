# skill是什么怎么写
skill = 给 agent 看的 SOP 说明书

skill 是长出来的：每次真实跑完，把踩到的坑回写进去

SKILL 是"约束清单"，不是"行为百科全书"。

确定性行为（怎么解析、怎么排版）已经由 generate.mjs + config.json 唯一实现

SKILL 再复述一遍只会制造第二份真相——我们有一轮查出的文档/代码不一致，恰恰就是"文档写太细"带来的漂移成本。

SKILL 该写的是：禁止事项（禁自创文件名、禁手打 ID、禁污染根目录）、契约（产物/退出码/回执）、失败处理。"已结束"这种走通用规则就自然正确的情况，一行都不该多写

# 文档落在哪里

在"我的文档"建一个专属文件夹，周报每周落进去，通知消息带链接：
```
dws drive +create-folder --name 周报 --format json   # 返回里的 nodeId 填进 config.json 的 folderId
```

# 亮点

1. 当接收时间、状态为空时，裁决为：不失败、留空、反向追问负责人

# 难点

## 沙箱和 dws 配置不可写的冲突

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