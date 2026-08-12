#!/usr/bin/env node
/**
 * gen-builtin-docs.mjs
 *
 * 扫描 Shadow 编译器源码，提取「定义 + 紧贴其上方的 // 注释」，
 * 生成 data/builtin-docs.json 供 VSCode 扩展做「免 LSP 解析」的即时 hover。
 *
 * 用法：
 *   node scripts/gen-builtin-docs.mjs [源码目录]
 *   或  SHADOW_SRC=/path/to/src node scripts/gen-builtin-docs.mjs
 *
 * 默认源码目录：仓库根的上一级的 shadow-0.5/src
 *   （即 ../../shadow-0.5/src，相对于本脚本所在 scripts/ 目录）
 *
 * 输出：data/builtin-docs.json
 *   结构：{ [name]: { kind: string, signature: string, doc: string } }
 *   - kind: function | variable | struct | enum | trait | type
 *   - signature: 定义首行（去尾随 { 与 ;）
 *   - doc: 紧贴定义上方的连续 // 注释块（去 // 前缀）
 *
 * 说明：本脚本只抓「紧贴」的注释块——遇到第一个非 // 行（含空行）即停止，
 * 因此函数体内部或隔了空行的注释不会被误当作文档。
 */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SRC =
    process.argv[2] ||
    process.env.SHADOW_SRC ||
    path.resolve(__dirname, '..', '..', 'shadow-0.5', 'src');

// 定义行的识别规则（捕获组 1 = 名字）
const defRe = [
    { re: /^\s*(?:pub\s+)?kimo\s+([A-Za-z_]\w*)\s*\(/, kind: 'function' },
    { re: /^\s*(?:pub\s+)?(?:let|const)\s+([A-Za-z_]\w*)/, kind: 'variable' },
    { re: /^\s*(?:pub\s+)?struct\s+([A-Za-z_]\w*)/, kind: 'struct' },
    { re: /^\s*(?:pub\s+)?enum\s+([A-Za-z_]\w*)/, kind: 'enum' },
    { re: /^\s*(?:pub\s+)?trait\s+([A-Za-z_]\w*)/, kind: 'trait' },
    { re: /^\s*(?:pub\s+)?type\s+([A-Za-z_]\w*)/, kind: 'type' },
];

function walk(dir, out) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (e.name.endsWith('.shadow')) out.push(p);
    }
}

const files = [];
walk(SRC, files);

const docs = {};
let count = 0;

for (const f of files) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
        for (const d of defRe) {
            const m = lines[i].match(d.re);
            if (!m) continue;
            const name = m[1];

            // 收集紧贴定义上方的连续 // 注释块（遇到非 // 行即停止）
            const docLines = [];
            let j = i - 1;
            while (j >= 0) {
                const t = lines[j].trim();
                if (t.startsWith('//')) {
                    docLines.unshift(t.replace(/^\/\/\s?/, ''));
                    j--;
                    continue;
                }
                break;
            }

            let sig = lines[i].trim().replace(/\s*\{\s*$/, '').replace(/;\s*$/, '');

            const entry = { kind: d.kind, signature: sig, doc: docLines.join('\n') };

            // 同名冲突：优先保留带文档的条目
            if (!docs[name]) {
                docs[name] = entry;
                count++;
            } else if (!docs[name].doc && docLines.length > 0) {
                docs[name] = entry;
            }
        }
    }
}

const outPath = path.resolve(__dirname, '..', 'data', 'builtin-docs.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(docs, null, 2));
console.log(
    `wrote ${outPath}\n  entries=${count}  from ${files.length} .shadow files under ${SRC}`
);
