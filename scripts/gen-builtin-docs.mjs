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

// ---- 第二遍：提取编译器硬编码内建（type_checker 的 tc_builtin_ret_type 白名单）----
// 这些内建不在任何 .shadow 源文件里（由编译器硬编码 + C 运行时实现），第一遍扫描
// 抓不到，hover 会回退慢速 LSP（对 main.shadow 这类大文件要跑数分钟 → 一直"正在加载"）。
// 这里从白名单自动解析名字 + 返回类型，保证全部内建都能即时 hover。

const TYPE_MAP = {
    TYPE_INT: 'int', TYPE_LONG: 'long', TYPE_DOUBLE: 'double', TYPE_FLOAT: 'float',
    TYPE_STRING: 'string', TYPE_BOOL: 'bool', TYPE_CHAR: 'char', TYPE_UNIT: 'void',
    TYPE_ANY: 'any', TYPE_ARRAY: 'array', TYPE_DICT: 'dict', TYPE_SET: 'set',
};
const typeName = (tok) => (TYPE_MAP[tok] || (tok ? tok.replace('TYPE_', '').toLowerCase() : '?'));

// 常用内建的精确签名 + 文档；其余用通用签名兜底（ret 来自白名单自动解析）
const CURATED_SIG = {
    'str_eq':       { sig: 'str_eq(a: string, b: string) -> int', doc: '判断两个字符串是否相等，相等返回 1，否则 0。' },
    'str_neq':      { sig: 'str_neq(a: string, b: string) -> int', doc: '判断两个字符串是否不相等，不等返回 1，否则 0。' },
    'len':          { sig: 'len(x) -> int', doc: '返回字符串的字符数或数组的元素个数。' },
    'print':        { sig: 'print(...args) -> void', doc: '向标准输出打印，参数个数不定（variadic）。' },
    'println':      { sig: 'println(...args) -> void', doc: '向标准输出打印并换行，参数个数不定（variadic）。' },
    'array_push':   { sig: 'array_push(arr, ...items) -> array', doc: '向数组末尾追加元素，返回数组本身；参数不定长（variadic）。' },
    'substr2':      { sig: 'substr2(s: string, start: int, end: int) -> string', doc: '取子串 [start, end)（左闭右开）。' },
    'str_join':     { sig: 'str_join(parts: array<string>, sep: string) -> string', doc: '用分隔符 sep 把字符串数组拼接成一个字符串。' },
    'str_split':    { sig: 'str_split(s: string, sep: string) -> array<string>', doc: '按分隔符 sep 切分字符串，返回字符串数组。' },
    'to_string':    { sig: 'to_string(x) -> string', doc: '把值转换为字符串。' },
    'int_to_str':   { sig: 'int_to_str(i: int) -> string', doc: '整数转十进制字符串。' },
    'long_to_str':  { sig: 'long_to_str(i: long) -> string', doc: 'long 转十进制字符串。' },
    'float_to_str': { sig: 'float_to_str(f: float) -> string', doc: 'float 转字符串。' },
    'double_to_str':{ sig: 'double_to_str(f: double) -> string', doc: 'double 转字符串。' },
    'bool_to_str':  { sig: 'bool_to_str(b: bool) -> string', doc: '布尔转字符串（"true"/"false"）。' },
    'char_to_str':  { sig: 'char_to_str(c: char) -> string', doc: '字符转长度为 1 的字符串。' },
    'str_index_of': { sig: 'str_index_of(s: string, sub: string) -> int', doc: '返回子串 sub 在 s 中首次出现的位置，未找到返回 -1。' },
    'str_contains': { sig: 'str_contains(s: string, sub: string) -> int', doc: 's 是否包含 sub，包含返回 1，否则 0。' },
    'str_starts_with': { sig: 'str_starts_with(s: string, prefix: string) -> int', doc: 's 是否以 prefix 开头，是返回 1，否则 0。' },
    'str_ends_with': { sig: 'str_ends_with(s: string, suffix: string) -> int', doc: 's 是否以 suffix 结尾，是返回 1，否则 0。' },
    'str_replace':  { sig: 'str_replace(s: string, from: string, to: string) -> string', doc: '把 s 中首次出现的 from 替换为 to。' },
    'str_trim':     { sig: 'str_trim(s: string) -> string', doc: '去除字符串首尾空白。' },
    'str_to_upper': { sig: 'str_to_upper(s: string) -> string', doc: '转大写。' },
    'str_to_lower': { sig: 'str_to_lower(s: string) -> string', doc: '转小写。' },
    'str_char_at':  { sig: 'str_char_at(s: string, i: int) -> string', doc: '取第 i 个字符（长度为 1 的字符串）。' },
    'str_format':   { sig: 'str_format(fmt: string, ...args) -> string', doc: '格式化字符串。' },
    'hashmap_new':  { sig: 'hashmap_new() -> dict', doc: '新建一个字典（ShadowDict）。' },
    'hashmap_get':  { sig: 'hashmap_get(map, key) -> string', doc: '按 key 取字典值（字符串）。' },
    'hashmap_insert': { sig: 'hashmap_insert(map, key, val) -> int', doc: '写入键值对，成功返回 0。' },
    'hashmap_contains': { sig: 'hashmap_contains(map, key) -> int', doc: '字典是否含有 key，有返回 1，否则 0。' },
    'hashmap_remove': { sig: 'hashmap_remove(map, key) -> int', doc: '删除 key，成功返回 0。' },
    'hashmap_size': { sig: 'hashmap_size(map) -> int', doc: '返回字典条目数。' },
    'hashmap_free': { sig: 'hashmap_free(map) -> int', doc: '释放字典。' },
    'set_new':      { sig: 'set_new() -> set', doc: '新建一个集合。' },
    'set_add':      { sig: 'set_add(s, v) -> int', doc: '向集合添加元素。' },
    'set_contains': { sig: 'set_contains(s, v) -> int', doc: '集合是否含有 v，有返回 1，否则 0。' },
    'set_remove':   { sig: 'set_remove(s, v) -> int', doc: '从集合移除 v。' },
    'set_size':     { sig: 'set_size(s) -> int', doc: '返回集合元素数。' },
    'set_free':     { sig: 'set_free(s) -> int', doc: '释放集合。' },
    'parse_int':    { sig: 'parse_int(s: string) -> int', doc: '字符串解析为整数。' },
    'parse_long':   { sig: 'parse_long(s: string) -> long', doc: '字符串解析为 long。' },
    'parse_float':  { sig: 'parse_float(s: string) -> double', doc: '字符串解析为浮点数。' },
    'parse_bool':   { sig: 'parse_bool(s: string) -> bool', doc: '字符串解析为布尔。' },
    'file_read':    { sig: 'file_read(path: string) -> string', doc: '读取整个文件内容为字符串。' },
    'file_write':   { sig: 'file_write(path: string, content: string) -> int', doc: '写文件，成功返回 0，失败 -1。' },
    'file_exists':  { sig: 'file_exists(path: string) -> int', doc: '文件是否存在，存在返回 1，否则 0。' },
    'file_delete':  { sig: 'file_delete(path: string) -> int', doc: '删除文件，成功返回 0，失败 -1。' },
    'file_list_dir':{ sig: 'file_list_dir(path: string) -> string', doc: '列出目录条目（分号分隔字符串）。' },
    'dir_create':   { sig: 'dir_create(path: string) -> int', doc: '创建目录，成功返回 0，失败 -1。' },
    'dir_delete':   { sig: 'dir_delete(path: string) -> int', doc: '删除目录，成功返回 0，失败 -1。' },
    'dir_exists':   { sig: 'dir_exists(path: string) -> int', doc: '目录是否存在，存在返回 1，否则 0。' },
    'path_exists':  { sig: 'path_exists(path: string) -> int', doc: '路径是否存在，存在返回 1，否则 0。' },
    'path_join':    { sig: 'path_join(...) -> string', doc: '拼接路径片段。' },
    'path_dirname': { sig: 'path_dirname(path: string) -> string', doc: '返回父目录。' },
    'path_basename':{ sig: 'path_basename(path: string) -> string', doc: '返回文件名。' },
    'path_normalize': { sig: 'path_normalize(path: string) -> string', doc: '规范化路径。' },
    'date_to_str':  { sig: 'date_to_str(...) -> string', doc: '日期格式化为字符串。' },
    'timestamp_to_str': { sig: 'timestamp_to_str(...) -> string', doc: '时间戳格式化为字符串。' },
    'nanotimestamp_to_str': { sig: 'nanotimestamp_to_str(...) -> string', doc: '纳秒时间戳格式化为字符串。' },
    'zip_list':     { sig: 'zip_list(...) -> string', doc: '列出压缩包条目（分号分隔字符串）。' },
    'zip_pack':     { sig: 'zip_pack(...) -> int', doc: '打包压缩，成功返回 0，失败 -1。' },
    'zip_unpack':   { sig: 'zip_unpack(...) -> int', doc: '解包压缩，成功返回 0，失败 -1。' },
    'content_hash': { sig: 'content_hash(...) -> string', doc: '计算内容哈希（hex 字符串）。' },
    'str':          { sig: 'str(x) -> string', doc: '把值转为字符串（通用转换）。' },
};

function extractBuiltins(srcDir) {
    const tcPath = path.join(srcDir, 'type_checker', 'type_checker.shadow');
    if (!fs.existsSync(tcPath)) return [];
    const tc = fs.readFileSync(tcPath, 'utf8');
    const start = tc.indexOf('pub kimo tc_builtin_ret_type(');
    const end = tc.indexOf('pub kimo tc_builtin_variadic_ok(');
    if (start < 0 || end < 0) return [];
    const region = tc.slice(start, end);
    const lines = region.split('\n');

    const out = [];
    let pending = [];
    let arrBase = null, arrElem = null;
    for (const line of lines) {
        const names = [...line.matchAll(/str_eq\(\s*name\s*,\s*"(\w+)"\s*\)/g)].map((m) => m[1]);
        if (names.length) pending.push(...names);
        const m1 = line.match(/return\s+mk_type\(\s*(TYPE_\w+)\s*\)/);
        if (m1) {
            const ret = typeName(m1[1]);
            for (const n of pending) out.push({ name: n, ret });
            pending = [];
            continue;
        }
        const m2 = line.match(/let\s+t\s*=\s*mk_type\(\s*(TYPE_\w+)\s*\)/);
        if (m2) { arrBase = typeName(m2[1]); continue; }
        const m3 = line.match(/t\.elem_type\s*=\s*mk_type\(\s*(TYPE_\w+)\s*\)/);
        if (m3) { arrElem = typeName(m3[1]); continue; }
        const m4 = line.match(/return\s+t\s*;/);
        if (m4) {
            const ret = arrBase === 'array' && arrElem ? `array<${arrElem}>` : (arrBase || 'array');
            for (const n of pending) out.push({ name: n, ret });
            pending = []; arrBase = null; arrElem = null;
        }
    }
    return out;
}

const builtins = extractBuiltins(SRC);
let bcount = 0;
for (const b of builtins) {
    if (docs[b.name]) continue; // 源文件里已有的真实定义优先
    const cur = CURATED_SIG[b.name];
    const signature = cur ? cur.sig : `${b.name}(...) -> ${b.ret}`;
    const doc = cur ? cur.doc : 'Shadow 编译器内置函数（硬编码，无需 import）。';
    docs[b.name] = { kind: 'builtin', signature, doc };
    bcount++;
}

const outPath = path.resolve(__dirname, '..', 'data', 'builtin-docs.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(docs, null, 2));
console.log(
    `wrote ${outPath}\n  source-entries=${count}  builtin-entries=${bcount}  total=${Object.keys(docs).length}  from ${files.length} .shadow files under ${SRC}`
);
