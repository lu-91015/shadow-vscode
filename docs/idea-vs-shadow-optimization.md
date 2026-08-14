# IDEA 语言基础设施 vs Shadow LSP：差距分析、参考文档与优化路线图

> 目的：回答「IDEA 为什么快」「IDEA 有 TC 吗」，量化 Shadow 0.5 当前 LSP 的差距，列出权威参考文档，并给出一份可直接落地的优化路线图——其中「引入 C 代码」是核心手段之一。

---

## 1. 执行摘要（TL;DR）

- **IDEA 不用 LSP 协议**，它快是因为架构层面把「昂贵的全量分析」前置成「一次性构建 + 增量维护的索引」，运行时纯查表；Shadow 当前是把「昂贵的全量分析」**每次请求都重做一遍**。
- 这是**量级差，不是优化差**。Shadow 自举固定点（stage2==stage3）本身是健康的，问题集中在 LSP 的**请求模型**。
- 实测（编译器自身 `main.shadow` 组合源码）：parse-only 快通道 **≈80.6s**，全量 compile **≈322s**。其中 TC（类型检查）约占 **242s**，是绝对瓶颈。
- **关键洞察**：hover / 跳转定义 / 大纲 / 语义高亮 这 90% 的交互功能**根本不需要 TC**，只需要语法/结构信息。IDEA 的瞬时感就来自「这些功能走查表，不碰 TC」。
- **项目里已经有 C 侧的快前端雏形**：`rt/shadow_index.c` 的 `shadow_index_tokens()` 已实现 C 词法 + 语义 token 快照（microsecond~ms 级），目前只服务于语义高亮。把它升级成「语法快前端（产出符号表）」是 ROI 最高的一步。
- 本次已在 VSCode 扩展侧用 TS 正则索引把 hover + 跳转定义从 322s 降到毫秒级（免 LSP）。下一步是把这份索引换成 C 前端产出的**精确**符号表，并下沉持久化。

---

## 2. IDEA 是怎么做的（为什么快）

### 2.1 首先要澄清：IDEA 不用 LSP

LSP 是微软给 VS Code 定的 JSON-RPC 标准。JetBrains 全家桶用的是自己从 2001 年演化的语言基础设施（Platform + PSI）。所以「IDEA 的 LSP 为什么快」是伪问题——**它快不是因为 LSP 实现得好，而是因为它根本没用 LSP，而是用了一套更激进的索引架构**。

### 2.2 四件套（这是它快的本质）

| 机制 | 作用 | Shadow 对应现状 |
|---|---|---|
| **① Stub Index（存根索引）** | 项目打开时后台多线程扫完所有文件，把「符号名 → 定义位置」持久化到磁盘二进制索引。Ctrl+B / 跳转定义 = **查表 O(1)**，零重解析、零编译。 | 无。LSP 每次请求都重跑整条管线。扩展侧有 TS 正则索引（粗糙、非语义、非持久）。 |
| **② PSI 常驻 + 增量解析** | 每个文件解析成 PSI 树（比 AST 多一点语义），最近访问的树常驻内存；改一个文件只重解析受影响小块，AST 增量更新。 | Shadow 每次都重建整棵语法树（无 PSI 常驻、无增量）。 |
| **③ 分层增量 TC** | 分析拆成多层 pass（语法 → 轻量引用解析 → 深度类型推断 → inspection）。只重查**受改动影响的符号及其依赖者**，在后台按优先级分批做，**不阻塞 UI**；且能处理**语法不完整的代码**（partial resolve）。 | TC 是「全量重跑」：对组合多模块源码重跑整遍类型检查（≈242s）。 |
| **④ 并发** | 索引构建、扫描、多文件分析走线程池多核并行。 | 单线程串行。 |

### 2.3 Dumb Mode 与 Partial Resolve

- 索引构建是后台长任务，期间进入 **Dumb Mode**：屏蔽所有依赖索引的功能，保留纯文本编辑。索引就绪切回 Smart Mode。这套「先可用、后增强」的模式保证了打开大项目时不会卡死。
- **Partial Resolve**：你正在输入一半的那行语法不完整，IDEA 做「尽力解析」，绝不因一处语法错就全树崩。Shadow 当前一旦源码有语法错，整次 compile 失败、诊断全空。

> 参考直觉：IDEA 把「智能提示」本质做成 Indexing Engine 在后台对源码的暴力拆解 + 查表；你按跳转时只是一次哈希查找。

---

## 3. Shadow 0.5 当前架构与慢的根因

### 3.1 自举 + LSP 请求模型

- Shadow 0.5 自举固定点：`build/shadow.exe`（0.4 引导器）→ 编译 `src/main.shadow` 得 stage2.ll → llc+clang 得原生 `X.exe` → 自举 stage3，字节一致即 PASS。**固定点健康**（stage2==stage3==11,010,197 B，PASS=925）。
- LSP 诊断链路：`didOpen`/`didChange` 标脏 → `lsp_tick` 防抖 → 跑**整条管线** `lex → parse → TC → (cg 准备)` → 输出诊断/符号。
- 问题不在固定点，而在 **LSP 把每次编辑都当成一次「完整编译」来跑**。

### 3.2 实测耗时拆分（编译器自身 `main.shadow`）

| 阶段 | 耗时 | 说明 |
|---|---|---|
| parse-only 快通道（tick） | **≈80.6s** | lex + parse，无 TC |
| 全量 compile | **≈322s** | lex + parse + TC + cg 准备 |
| → 其中 **TC 占比** | **≈242s** | 绝对瓶颈 |
| codegen（llc+clang） | ~1s | 已很快，不是问题 |

> 结论：**TC 占 75% 的耗时**。而 hover / 跳转定义 / 大纲 / 语义高亮 全都不需要 TC——它们需要的只是「符号名 + 定义位置 + 结构」。把这类功能从 TC 路径上剥下来，就能把交互延迟从「分钟级」降到「毫秒级」。

### 3.3 已有的、但不够的设施

- **C 侧快前端（已被忽视的宝藏）**：`rt/shadow_index.c:1505` 的 `shadow_index_tokens(const char* src)` 是 **纯 C 实现**的词法 + 语义 token 快照（delta 编码 JSON），由 `lsp.shadow:1140 lsp_index_tokens_json` → `@extern shadow_index_tokens` 调用。**它 microseconds~ms 级，完全绕过了 Shadow 编译器管线**。但目前**只产 token（用于高亮），不产符号表**。
- **扩展侧 TS 正则索引（本次已做）**：`src/extension.ts` 的 `provideHover` / `provideDefinition` 中间件接管 hover 与跳转定义，毫秒级免 LSP。但它是**正则级**，不做语义作用域分析，精度有限（同名多候选只能全列）。
- **Shadow 词法器本身已原生**：`src/lexer/lexer.shadow:299 tokenize` 经 LLVM 编译为原生代码，且已微优化（`lx_len` 只算一次、`lx_ctab` 查表）。所以「把词法器用 C 重写来提速」收益很小——**真正收益是「绕过整条 Shadow 管线（尤其 TC 242s）」，用 C 做 syntax-only 快前端**（相当于 IDEA 的 tree-sitter 角色）。

---

## 4. 差距对比表（一览）

| 维度 | IDEA | Shadow 0.5 当前 | 差距等级 |
|---|---|---|---|
| 协议 | 自有 PSI/RDA | LSP（JSON-RPC） | 架构级 |
| 跳转定义 | Stub Index 查表 O(1) | 每次重跑整条管线（或扩展正则） | 量级差 |
| hover | 索引 + 文档查表 | 扩展正则（已优化）；LSP 则 322s | 已缓解但非最优 |
| 大纲/符号 | 索引增量维护 | LSP documentSymbol 每次重建 | 量级差 |
| 类型检查 | 分层 + 增量 + 后台 | 全量重跑 ≈242s | 量级差 |
| 增量解析 | PSI 增量 + 脏区传播 | 无，整树重建 | 架构级 |
| 索引持久化 | 落盘，重开即加载 | 无（扩展索引每次重开重建） | 中 |
| 不完整代码 | partial resolve 不崩 | 一处语法错整次失败 | 中 |
| 并发 | 线程池多核 | 单线程 | 中 |

---

## 5. 参考文档（权威入口）

**IntelliJ Platform 官方（plugins.jetbrains.com/docs/intellij）**
- 索引与 PSI Stub 总览：https://plugins.jetbrains.com/docs/intellij/indexing-and-psi-stubs.html
- Stub Indexes（符号名→PSI 元素）：https://plugins.jetbrains.com/docs/intellij/stub-indexes.html
- 提升索引性能（Avoid Using AST / LightTree / LighterAST）：https://plugins.jetbrains.com/docs/intellij/indexing-and-psi-stubs.html#improving-indexing-performance
- PSI 性能与缓存（Cache results of heavy computations）：https://plugins.jetbrains.com/docs/intellij/psi-performance.html
- Dumb Mode / DumbService：https://plugins.jetbrains.com/docs/intellij/dumb-mode.html
- 通用语言支持架构（Lexer/Parser/PSI）：https://plugins.jetbrains.com/docs/intellij/language-workflow.html

**第三方解读（帮助建立直觉）**
- IntelliJ Rust 插件 PSI 解析：名称解析是「从引用向上遍历 PSI 惰性解析」，只解析当前打开文件 + 依赖，而非一次性解析整个 crate（与 rustc 不同）——这正是「增量、惰性」的范例。
- ZeroStudio 双解析器架构（Tree-Sitter 快/近似 + ANTLR/JDT 准/全）：证明「快前端 + 准后端」分工是工业界通行做法。

**VS Code / LSP 侧**
- LSP 规范（Definition / Hover / DocumentSymbol）：https://microsoft.github.io/language-server-protocol/specifications/
- VSCode 扩展 middleware（接管 hover/definition 回退服务器）：https://code.visualstudio.com/api/language-extensions/language-server-extension-guide

---

## 6. 优化路线图（按 ROI 排序）

### P0 — 静态/语法层服务剥离（已做一半，继续收口）
- 已完成：扩展侧 `provideHover` + `provideDefinition` 接管，毫秒级免 LSP（本次 `shadow-vscode`）。
- 待做：把扩展侧的正则索引**替换为 C 快前端产出的精确符号表**（见 P1），消除「同名全列、无作用域」的精度问题。
- 收益：交互类功能（hover/跳转/大纲/高亮）全部脱离 TC，延迟从分钟级 → 毫秒级。

### P1 — 升级 `rt/shadow_index.c` 为「语法快前端」
- 现状：它只产 **token 快照**（高亮用）。
- 改造：在 C 里加一个轻量**递归下降 parser**，产出紧凑 JSON/二进制**符号表**：`{ 符号名 → [{file, line, col, kind, scope}] }` + 导入关系 + 文档注释。
- 消费方：`lsp.shadow` 的 `lsp_index_tokens_json` 直接返回符号表；扩展 `provideDefinition/Hover/DocumentSymbol` 消费它。
- 落点文件：`rt/shadow_index.c`、`src/lsp/lsp.shadow:1140`、`src/api/compile_api.shadow:41 (idx_tokens)`、`src/extension.ts`。
- 收益：hover/跳转/大纲/语义高亮**全部即时且精确**，且完全不碰 Shadow TC（≈242s 被跳过）。

### P2 — 持久化索引（对齐 IDEA Stub Index 落盘）
- 把 P1 的符号表/索引**落盘**（项目级缓存），重开窗口直接加载，省去每次重建扫描。
- 加 **stub version**：源码格式变化时整体失效重建（对齐 `IStubFileElementType.getStubVersion()`）。
- 收益：冷启动从「扫全项目」→「读盘加载」。

### P3 — 增量 TC 传播（编译器侧，对齐 IDEA 分层增量 TC）
- 在 TC 阶段引入「脏区 → 只重查受影响符号及其依赖者（反向依赖图）」。
- 后台按优先级分批做，不阻塞 UI；引入 **Dumb Mode 等价物**（索引就绪前只给纯文本编辑）。
- 收益：把 242s 的全量 TC 降到「仅受改动影响的部分」，诊断延迟从分钟级降到秒级。

### P4 — 并发与扫描并行
- 符号表构建、多文件扫描走线程池（C 侧 `shadow_index.c` 天然易并行）。
- 收益：大项目索引时间随核数近似线性下降。

---

## 7. 「引入 C 代码」专项方案

### 7.1 为什么是 C，而不是「把 Shadow 词法器再优化」

- Shadow 词法器/解析器**已经被 LLVM 编译成原生代码**（`tokenize` 在 `stage2.ll`/`stage3.ll` 里是原生函数），再手写 C 词法器**几乎不会更快**——瓶颈不在「词法器是不是 C 写的」，而在「**每次请求都重跑整条管线（尤其 TC 242s）**」。
- 真正的 C 收益是：**用一个独立、纯 C 的语法快前端，彻底绕过 Shadow 编译器做编辑器功能**。这正是 IDEA 的 tree-sitter / ZeroStudio 的 Tree-Sitter 层所扮演的角色——快、近似、不依赖语义。

### 7.2 项目里已有权威起点：`rt/shadow_index.c`

```
rt/shadow_index.c:1505   const char* shadow_index_tokens(const char* src) { ... }
rt/shadow_index.c:1904   /* 语义 token 快照（delta 编码 JSON），自测 shadow_index_tokens */
```
它已经是纯 C、microsecond~ms 级、被 LSP 通过 `@extern` 调用。**不需要从零造轮子**——扩展它即可。

### 7.3 方案步骤

1. **扩充 C 前端**：在 `shadow_index.c` 现有词法基础上，加一个递归下降 parser，输出符号表 JSON：
   - 顶层声明：`kimo`/`pub kimo` 函数、`struct`/`enum`/`trait`/`impl`、全局 `let`/`pub let`、类型别名。
   - 每个符号带 `file/line/col/kind/scope`，以及上方 `//` 文档注释。
   - 记录 `import a.b.c` 导入关系（用于跨文件跳转与别名解析）。
2. **统一语义事实源**：C 前端与 Shadow 编译器必须共享同一份语法定义，避免「C 解析和真实编译器行为漂移」。推荐做法：C 前端作为**影子 parser**（gold parser 的轻量镜像），仅用于编辑器；语义正确性仍以 Shadow TC 为准。
3. **LSP/扩展消费**：
   - `lsp.shadow:1140 lsp_index_tokens_json` 直接返回符号表（替代/增强现有 token 快照）。
   - 扩展 `provideDefinition`/`provideHover`/`DocumentSymbol` 优先查 C 前端符号表，查不到（如编译器硬编码内建 `str_eq`、局部变量）再回退 LSP。
4. **边界与风险**：
   - C 前端只做 **syntax-only**，不解析泛型/宏/类型推导等语义特性——这些仍交给 Shadow TC（后台、节流）。
   - 同名多候选（不同包同名函数）：C 前端可解析导入作用域做消歧；若无法消歧则照常返回多位置供用户选择。
   - 语法不完整（输入一半）：C 前端需具备 **partial parse** 容错（跳过坏行、不崩），对齐 IDEA 的 partial resolve。

### 7.4 收益预期

| 功能 | 当前（LSP 全量） | 引入 C 快前端后 |
|---|---|---|
| 跳转定义 / hover / 大纲 / 高亮 | 322s（或扩展正则，粗糙） | **ms 级、精确** |
| 诊断（TC 错误） | 322s | 后台节流，秒~十秒级（P3 后进一步降） |
| 冷启动索引 | 每次重扫 | 落盘加载（P2） |

---

## 8. 结论与建议落地顺序

1. **立刻可做、零风险**：扩展侧已经把 hover + 跳转定义剥离出 LSP（本次交付 `shadow-0.5.0.vsix`）。先让用户验证体感。
2. **最高 ROI 下一步**：升级 `rt/shadow_index.c` 产出**符号表**（P1），把扩展侧正则索引换成精确 C 符号表——这是「引入 C 代码」最直接、收益最大的一步，且基础设施已存在。
3. **中长期**：持久化索引（P2）+ 增量 TC 传播（P3）+ 并发（P4），逐步逼近 IDEA 的「索引查表」体验。

> 一句话：**IDEA 把「昂贵的全量分析」前置成「一次性构建 + 增量维护的索引」，运行时纯查表；Shadow 当前把「昂贵的全量分析」每次请求都重做一遍。引入 C 快前端，就是给 Shadow 补上「查表」这一层——而它离我们只有 `rt/shadow_index.c` 一步之遥。**
