// 周报生成器（参数化通用版）：读 requirements.xlsx + config.json -> weekly-report.docx + title.txt + inquiries.json
// 契约：失败 process.exit(1) 且 stderr 为可直接转达的中文原因
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
         WidthType, HeadingLevel, ExternalHyperlink, AlignmentType,
         BorderStyle, UnderlineType, VerticalAlign } from 'docx';
const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const die = msg => { console.error(msg); process.exit(1); };
const cfgPath = process.env.WR_CONFIG || path.join(process.cwd(), 'config.json');
if (!fs.existsSync(cfgPath)) die('config.json 不存在：请复制 config.example.json 为 config.json 并填写；真实配置不要提交到 git');
const CFG = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
for (const k of ['sheetName', 'columns', 'devOrder', 'newTag', 'tagRules', 'summaryTemplate', 'headings', 'noneText'])
  if (!(k in CFG)) die(`config.json 缺字段：${k}`);
const COL = {};
for (const [k, letter] of Object.entries(CFG.columns)) COL[k] = XLSX.utils.decode_cell(letter + '1').c;

const SEP_RE = /^(\d{1,2})月(\d{1,2})日至(\d{1,2})月(\d{1,2})日$/;
const SHEET = CFG.sheetName;
if (!fs.existsSync('requirements.xlsx')) die('requirements.xlsx 不存在');
let wb;
try { wb = XLSX.readFile('requirements.xlsx'); } catch (e) { die('读取 requirements.xlsx 失败：' + e.message); }
if (!wb.SheetNames.includes(SHEET)) die(`找不到需求看板「${SHEET}」，请检查表结构`);
const ws = wb.Sheets[SHEET];
const ref = XLSX.utils.decode_range(ws['!ref'] || 'A1:G1');
const cellAt = (r, c) => ws[XLSX.utils.encode_cell({ r, c })];
const textAt = (r, c) => { const x = cellAt(r, c); return x && x.v != null ? String(x.v) : ''; };
const compact = s => s.replace(/\s+/g, '');

// ---- 选周：表中最下方分隔行=最新一周，与运行日无关 ----
let run;
if (process.argv[2]) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(process.argv[2]);
  if (!m) die('运行日期格式应为 YYYY-MM-DD');
  run = new Date(+m[1], +m[2] - 1, +m[3]);
} else {
  const now = new Date();
  run = new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
const runY = run.getFullYear(), runM = run.getMonth() + 1, runD = run.getDate();
const seps = [];
for (let r = ref.s.r; r <= ref.e.r; r++) {
  const raw = compact(textAt(r, COL.status));
  const m = SEP_RE.exec(raw);
  if (!m) continue;
  const [m1, d1, m2, d2] = m.slice(1).map(Number);
  const endY = (m2 < runM || (m2 === runM && d2 <= runD)) ? runY : runY - 1;
  const startY = m1 > m2 ? endY - 1 : endY;
  seps.push({ row: r, text: raw, start: new Date(startY, m1 - 1, d1), end: new Date(endY, m2 - 1, d2) });
}
if (!seps.length) die('找不到需求表中的周分隔行，请检查表结构');
const sep = seps[seps.length - 1];

function parseRecv(dRaw) {
  let m = /(\d{1,2})-(\d{1,2})\s*接收/.exec(dRaw);
  if (m) {
    const mm = +m[1], dd = +m[2];
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return { md: null, show: '' };
    return { md: [mm, dd], show: String(mm).padStart(2, '0') + String(dd).padStart(2, '0') };
  }
  m = /(\d{3,4})\s*接收/.exec(dRaw);
  if (!m) return { md: null, show: '' };
  const d = m[1];
  const mm = d.length === 4 ? +d.slice(0, 2) : +d.slice(0, 1);
  const dd = d.length === 4 ? +d.slice(2) : +d.slice(1);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return { md: null, show: '' };
  return { md: [mm, dd], show: d };
}

const RELEASE_RE = new RegExp(`^${CFG.releasedPrefix || '已发布'}(\\d{3,4})$`);
function parseRow(r) {
  const name = textAt(r, COL.name).trim();
  if (!name) return null;
  const aClean = compact(textAt(r, COL.status)).replace(new RegExp(`${CFG.newTag.text}$`), '');
  const pm = RELEASE_RE.exec(aClean);
  const status = pm ? (CFG.releasedPrefix || '已发布') : aClean;
  const pubNo = pm ? pm[1] : '';
  const bCell = cellAt(r, COL.name);
  const bLink = bCell && bCell.l && bCell.l.Target ? String(bCell.l.Target).replace(/&amp;/g, '&') : '';
  const fCell = cellAt(r, COL.link);
  const fLink = fCell && fCell.l && fCell.l.Target ? String(fCell.l.Target).replace(/&amp;/g, '&') : '';
  const link = bLink || fLink; // B 列优先，否则回退链接列（一格至多一个超链接）
  const { md, show } = parseRecv(textAt(r, COL.recv));
  let isNew = false;
  if (md) {
    const y0 = sep.start.getFullYear();
    for (const y of [y0, y0 + 1]) {
      const d = new Date(y, md[0] - 1, md[1]);
      if (d >= sep.start && d <= sep.end) { isNew = true; break; }
    }
  }
  const devs = textAt(r, COL.dev).split(/[+＋]/).map(s => s.trim()).filter(Boolean);
  if (!devs.length) devs.push('');
  const tag = new RegExp(CFG.tagRules.h5Pattern, 'i').test(name) ? CFG.tagRules.h5Tag : CFG.tagRules.defaultTag;
  const full = (CFG.fullProgressStatuses || []).includes(status) ? '开发100%；' : '';
  const tail = status ? (status === (CFG.releasedPrefix || '已发布') ? `${pubNo}发布` : status) + '；' : '';
  const progress = (show ? `${show}接收；` : '') + full + tail;
  let product = '';
  const prodRaw = textAt(r, COL.product).trim().replace(/^\s*产品\s*[:：]\s*/, '');
  if (prodRaw) product = prodRaw.split(/[，,；;、]/).map(s => s.trim()).find(Boolean) || '';
  let remark = '';
  const gRaw = textAt(r, COL.remark).trim();
  if (gRaw) remark = gRaw.includes('备注') ? gRaw.slice(gRaw.indexOf('备注') + 2).replace(/^\s*[:：]\s*/, '').trim() : gRaw;
  return { name, link, status, pubNo, isNew, devs, tag, progress, product, remark,
           missRecv: !md, missStatus: !status, fill: (CFG.rowFill || {})[status] || '' };
}

const rows = [];
for (let r = sep.row + 1; r <= ref.e.r; r++) {
  if (SEP_RE.test(compact(textAt(r, COL.status)))) continue;
  if (!textAt(r, COL.name).trim()) break;
  const row = parseRow(r);
  if (row) rows.push(row);
}

const N = rows.filter(x => x.isNew).length;
const MR = rows.filter(x => x.status === (CFG.releasedPrefix || '已发布')).length;
const K = rows.filter(x => x.status === (CFG.pendingStatus || '待发布')).length;

// ---- 追问清单 ----
const inquiries = [];
const tpl = CFG.inquiryTemplate || '{dev}你好，打扰了～整理周报时发现「{name}」需求还缺少{what}，麻烦方便时补充一下，辛苦了，谢谢！';
for (const row of rows) for (const dev of row.devs) {
  const uid = (CFG.devUidMap || {})[dev.replace(/\s/g, '')] || '';
  if (row.missRecv)   inquiries.push({ uid, dev, name: row.name, what: '接收时间', content: tpl.replace('{dev}', dev).replace('{name}', row.name).replace('{what}', '接收时间') });
  if (row.missStatus) inquiries.push({ uid, dev, name: row.name, what: '开发状态', content: tpl.replace('{dev}', dev).replace('{name}', row.name).replace('{what}', '开发状态') });
}
fs.writeFileSync('inquiries.json', JSON.stringify(inquiries, null, 2));

// ---- 渲染 docx ----
const expanded = [];
for (const row of rows) for (const dev of row.devs) expanded.push({ ...row, dev });
const groups = new Map((CFG.devOrder || []).map(n => [n, []]));
for (const row of expanded) { if (!groups.has(row.dev)) groups.set(row.dev, []); groups.get(row.dev).push(row); }
const title = sep.text + (CFG.titleSuffix || '周报');

const P = (runs, o = {}) => new Paragraph({ children: Array.isArray(runs) ? runs : [runs], ...o });
const T = (text, o = {}) => new TextRun({ text, ...o });
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' };
const CELL_OPTS = { verticalAlign: VerticalAlign.CENTER };
const trs = [new TableRow({ children: (CFG.tableHeaders || ['开发人员','需求','进度','产品','备注']).map(h => new TableCell({ ...CELL_OPTS, children: [P(T(h))] })) })];
for (const [dev, list] of groups) {
  if (!list.length) {
    trs.push(new TableRow({ children: [
      new TableCell({ ...CELL_OPTS, children: [P(T(dev))] }),
      new TableCell({ ...CELL_OPTS, columnSpan: 4, children: [P(T(CFG.noneText))] }) ] }));
    continue;
  }
  list.forEach((row, i) => {
    const cells = [];
    if (i === 0) cells.push(new TableCell({ ...CELL_OPTS, rowSpan: list.length, children: [P(T(dev))] }));
    const nameRuns = [];
    if (row.link) nameRuns.push(new ExternalHyperlink({ link: row.link, children: [T(row.name, { color: CFG.linkColor || '0563C1', underline: { type: UnderlineType.SINGLE } })] }));
    else nameRuns.push(T(row.name));
    nameRuns.push(T(row.tag));
    if (row.isNew) nameRuns.push(T(CFG.newTag.text, { color: CFG.newTag.color }));
    const shaded = row.fill ? { shading: { fill: row.fill } } : {};
    cells.push(new TableCell({ ...CELL_OPTS, ...shaded, children: [P(nameRuns)] }));
    cells.push(new TableCell({ ...CELL_OPTS, ...shaded, children: [P(T(row.progress))] }));
    cells.push(new TableCell({ ...CELL_OPTS, ...shaded, children: [P(T(row.product))] }));
    cells.push(new TableCell({ ...CELL_OPTS, ...shaded, children: [P(T(row.remark))] }));
    trs.push(new TableRow({ children: cells }));
  });
}
const st = CFG.summaryTemplate.replace('{N}', String(N)).replace('{M}', String(MR)).replace('{K}', String(K));
const sumRuns = [];
for (const part of st.split(/(\d+)/)) sumRuns.push(T(part, /^\d+$/.test(part) ? { bold: true } : {}));
const doc = new Document({ sections: [{ children: [
  P(T(CFG.headings.summary), { heading: HeadingLevel.HEADING_2 }),
  P(sumRuns),
  new Table({ width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER, insideHorizontal: BORDER, insideVertical: BORDER },
    rows: trs }),
  P(T(CFG.headings.nextTitle), { heading: HeadingLevel.HEADING_2 }),
  P(T(CFG.headings.nextBody)),
] }] });
fs.writeFileSync('weekly-report.docx', await Packer.toBuffer(doc));
fs.writeFileSync('title.txt', title + '\n', 'utf8');
console.log(`本地模具已生成（尚未发布到钉钉）（${title}；周块=${sep.text}；N=${N} M=${MR} K=${K}；周块原始行=${rows.length}；追问=${inquiries.length}）`);
