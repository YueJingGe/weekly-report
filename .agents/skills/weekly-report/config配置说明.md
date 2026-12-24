
> 真实配置 `config.json` 永不入库（.gitignore）；入库的只有 `config.example.json`（示例值）。运行只认 config.json，缺失即报错，不静默兜底。

| 字段 | 必填 | 空值/缺省语义 | 说明与获取方式 |
| --- | --- | --- | --- |
| sheetName | 是 | 缺字段即报错 | 需求表工作表名（如「2026需求看板」） |
| columns | 是 | 缺字段即报错 | 列映射：status/name/dev/recv/product/link/remark → 列字母（A-G） |
| reqNode | 是（取数步用） | 空则取数步报错 | 需求表 dentryUuid：`dws drive +inspect --node <表URL> --format json` 回执程序化提取，禁手打 |
| folderId | 否 | 空=导入默认位置（组织空间根），跳过重名校验与回执验证 | 周报目标文件夹 nodeId：`dws drive +create-folder` 回执提取 |
| notifyToMap | 是 | 缺字段或空映射则通知步报错 | 通知对象映射 姓名→解析串：键=姓名（话术 {to}）、值=传给 `dws chat +dm --to` 的解析串（姓名/花名/userId 均可，须唯一命中；纯数字 userId 可能歧义命中多条被拦，如 12345）；发送顺序=JSON 键插入顺序；与 devOrder/devUidMap 独立维护（通知人不必是需求表开发） |
| leaderToMap | 是 | 缺字段或空映射=weekly-report-notify 按失败处理 | 与 notifyToMap 完全相同（格式、解析规则、发送顺序均一致），仅业务定位不同：领导通知，由 weekly-report-notify 发送 |
| notifyTemplate | 是 | 缺字段则通知步报错 | 通知话术模板，占位 {to}=当前条目键（姓名）、{title}=文档名（title.txt）、{url}=文档链接 |
| devOrder | 是 | 空数组=不预置固定人员行 | 表格第一列人员固定序；名单外按首次出现序追加 |
| devUidMap | 否 | 空映射=所有追问记入"无法追问"名单 | 人员→userId（追问单聊用）；加人时同步 |
| releasedPrefix | 否 | 默认「已发布」 | 已发布状态前缀（匹配 `^<前缀>(\d{3,4})$` 提取发布号） |
| pendingStatus | 否 | 默认「待发布」 | 汇总句 K 计数的状态名 |
| fullProgressStatuses | 否 | 空=进度串永不加"开发100%" | 哪些状态在进度串中加「开发100%；」段 |
| rowFill | 否 | 空映射=全表无底色 | 状态→行背景色（hex 无#），仅作用于需求/进度/产品/备注四格 |
| newTag | 是 | 缺字段即报错 | 本周新增标签：{text, color}，如 {「【本周新增】","FE0300"} |
| tagRules | 是 | 缺字段即报错 | 端标签：{h5Pattern, h5Tag, defaultTag} |
| linkColor | 否 | 默认 0563C1 | 需求名超链接文字色 |
| titleSuffix | 否 | 默认「周报」 | 文档名=分隔行文本+此后缀 |
| tableHeaders | 否 | 默认五列标准表头 | 表头文案数组 |
| noneText | 是 | 缺字段即报错 | 无人时的合并格文案（如「暂无」） |
| summaryTemplate | 是 | 缺字段即报错 | 汇总句模板，含 {N}{M}{K} 占位（渲染后仅数字加粗） |
| headings | 是 | 缺字段即报错 | {summary, nextTitle, nextBody} 三个固定文案 |
| inquiryTemplate | 否 | 默认「{dev}好，打扰了～整理周报时发现「{name}」需求还缺少{what}，麻烦方便时补充一下，辛苦了，谢谢！」 | 追问消息模板，占位 {dev}{name}{what} |