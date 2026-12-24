---
name: weekly-report
description: 生成需求周报：解析需求表 xlsx 中最新一周块（表中最下方周分隔行），按 config.json 的规则生成带样式钉钉文档并单聊通知。触发词：根据需求表写周报。
---

# 周报生成 Skill（通用模板）

## 范围与边界
- 工作目录：所有运行（automation 与手动一律）先在当前工作目录 `mkdir -p .run && cd .run`，步骤1-5 全部在 .run 内执行，不污染仓库根目录
- dws 配置目录：使用 dws 默认配置目录 `~/.dws`（已加入 Codex writable_roots，沙箱可写）；
- 凭证边界：登录态由 dws 保存在 `~/Library/Application Support/dws-cli`（沙箱只读），登录与 token 刷新在终端完成；沙箱在终端授权后的 access token 有效期（约 2 小时）内执行步骤1-5
- 依赖：automation 环境按 memory 自适应、含依赖安装；手动运行从 skill 目录拷贝 generate.mjs 与 config.json（无 config.json 时先拷 config.example.json 为 config.json 并填写），再 `npm i xlsx docx`；干跑验证可再拷同目录 需求表示例.xlsx 为 requirements.xlsx
- 落盘文件固定命名（禁止自创其他文件名）：requirements.xlsx（步骤1 取数）、weekly-report.docx / title.txt / inquiries.json（步骤2 产出）、existing.json（步骤4.1 列表回执）、verify.json（步骤4.4 回执验证）、err.log（stderr 日志）
- 日志：步骤1-5 各命令 stderr 统一追加 `2>> err.log`；失败通知的错误摘要从 err.log 读取
- ID 提取：所有 ID 一律从命令回执或 config.json 程序化提取，禁止手打眼抄
- 失败处理：任一步失败 → 停止后续步骤、保留本地产物、在当前运行结果报告步骤序号+错误摘要
  
## 执行流程
0. 认证引导（每次运行第一步，先于取数）：
   1. `dws auth status --format json`；`authenticated == true` → 进入步骤1
   2. `authenticated != true` → **立即结束本次运行**：不取数、不生成、不发布、不追问、不发任何单聊、不在沙箱内发起登录；在运行结果最前面输出引导原文：
      > 需要你在终端授权（约 1 分钟）：`dws auth login`
      > 授权完成后回本任务说「继续」，我在 access token 有效期内（约 2 小时）跑完步骤1-5。
   3. 用户回「继续」后重新执行 0.1 校验；通过才往下走，仍不通过则重复 0.2 引导
   4. 本步骤不发 dws 单聊（通知自身需登录态），只在当前运行结果报告
1. 取数：`dws drive download --node <config.reqNode> --output requirements.xlsx --overwrite --format json`
   （需求表是在线编辑的 xlsx，**禁用 dws sheet**，它只支持原生 axls）
2. 解析生成：从 skill 目录拷贝 generate.mjs 与 config.json 到当前工作目录后 `node generate.mjs`
   - 缺失或退出码非 0 → 按失败处理
   - 契约：读 requirements.xlsx；产出 weekly-report.docx（本地模具，同名覆盖、不上传、不删）、title.txt（单行=文档名）、inquiries.json（追问清单，可为空数组）
3. 追问：读 inquiries.json；逐条对值非空者执行 `dws chat +dm --to <条目值> --content "<content>" --yes --format json`；值为空者不发送、记入"无法追问"名单；清单为空则跳过
4. 发布：
   1. `dws drive +list --folder <config.folderId> --format json > existing.json`（folderId 为空则跳过重名校验与 --folder 参数）
   2. 重名校验：基础标题=title.txt；已被占用则按 `基础标题1`、`基础标题2`… 取第一个未占用名写回 title.txt
   3. `dws doc +import --file ./weekly-report.docx --name "$(cat title.txt)" [--folder <config.folderId>] --yes --format json`
   4. 回执验证：`dws drive +list --folder <config.folderId> --format json > verify.json`，确认 verify.json 中返回名称**去掉扩展名（如 .adoc）后**等于 title.txt；不在=按失败处理
   - URL=返回的 url 字段；无 url 则拼 `https://alidocs.dingtalk.com/i/nodes/` + 返回的 nodeId
5. 通知：对 config.notifyToMap 中每个条目（姓名→解析串，按 JSON 键插入顺序）执行 `dws chat +dm --to <条目值> --content "<渲染后的 config.notifyTemplate>" --yes --format json`；渲染规则：{to}=条目键（姓名）、{title}=title.txt 内容、{url}=文档链接，所有占位符必须替换为真实值后才可发送；notifyToMap 缺字段或空映射、条目值为空、notifyTemplate 缺字段 → 按失败处理；"无法追问"名单非空时追加一行声明；任一条目发送失败 → 按失败处理（摘要注明失败姓名）

## 解析要点
- 列映射/表名/人员顺序/色值/文案模板等**一切取值以 config.json 为准**
- 周分隔行=状态列去空白后匹配 `^(\d{1,2})月(\d{1,2})日至(\d{1,2})月(\d{1,2})日$`；取**表中最下方一条**=最新一周，与运行日无关；一条都没有=按失败处理
- 最下方分隔行的块为空：照实输出空周报（固定人员皆 noneText），不向上回找（已确认裁决）
- 周块=分隔行下一行起，到名称列 trim 后为空的行止；块内再遇分隔行跳过
- 超链接读 cell.l.Target，将 &amp; 反转义为 &
- 状态解析：匹配 `^<releasedPrefix>(\d{3,4})$` → 已发布+发布号；否则状态=原文
- 接收日期=接收列首个 `(\d{1,2})-(\d{1,2})接收` 或 `(\d{3,4})接收`；缺失=不失败、接收段留空、记追问
- 状态缺失（状态列空）=不失败、状态尾留空无底色、记追问
- 本周新增=接收日期落在所选周区间内（含端点，跨年按区间实际年份）

## 周报规则（结构；取值见 config.json；generate.mjs 是唯一代码实现）
1. 文档名=分隔行文本+titleSuffix；**正文不写标题段落**，正文自 headings.summary 的 H2 开始
2. 汇总句=summaryTemplate 渲染，仅数字加粗
3. 表头=tableHeaders；人员按 devOrder 预置行，名单外按首次出现序追加；同人多行第一列 rowSpan 合并；无人=一行且其余列 columnSpan 合并写 noneText
4. 需求格=链接(有则 ExternalHyperlink)+tagRules 标签+新增标签(newTag 色)；进度格=非空段[接收段,开发100%段(fullProgressStatuses 命中才加),状态尾(已发布=发布号+发布)]以"；"连接末尾补"；"；产品格=去"产品："前缀按[，,；;、]取首段；备注格=G列非空即写；含"备注"前缀则去前缀（含其后冒号与空白）
5. 行背景=rowFill 按状态命中，仅需求/进度/产品/备注四格；第一列与表头永无背景
6. 结尾=headings.nextTitle H2 + headings.nextBody 段落

## 维护约定
generate.mjs 是「周报规则」段的唯一代码实现；规则变更时先改本段步骤文字，再同步修改 generate.mjs 并用上一周 xlsx 快照回归验证。

## 自检（生成后逐条核对，任一不符即按失败处理）
- 文档名=分隔行文本+titleSuffix；正文无标题段落；N/M/K 与表格行数自洽
- 汇总句与模板逐字符一致（仅数字加粗）
- 新增标签色、行背景色与 config 一致且不含第一列
- 合并与 noneText 规则符合
- 文档位于 config.folderId 文件夹（回执验证过）
- 通知含真实链接；
- 追问清单值非空条目均已发送
