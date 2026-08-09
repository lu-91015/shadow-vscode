# 架构设计文档

> 本文档描述 shadow-vscode 扩展的整体架构、通信协议、模块结构、数据流、缓存机制和文件监听等核心设计。

---

## 目录

1. [整体架构](#1-整体架构)
2. [通信协议](#2-通信协议-json-rpc-over-stdio)
3. [模块结构与职责](#3-模块结构与职责)
4. [数据流](#4-数据流)
5. [LSP 服务器能力](#5-lsp-服务器能力)
6. [GC 与缓存架构](#6-gc-与缓存架构)
7. [文件监听机制](#7-文件监听机制)

---

## 1. 整体架构

shadow-vscode 扩展采用标准的 **Language Client + Language Server** 双进程架构。这是 LSP 协议的推荐模式，将编辑器 UI 与语言分析逻辑完全解耦。

### 1.1 架构总览

```
┌─────────────────────────────────────────────────────────┐
│                    VSCode 编辑器进程                      │
│                                                         │
│  ┌───────────────┐    ┌──────────────────────────────┐ │
│  │  用户编辑交互   │───▶│   VSCode Extension Host       │ │
│  │  (键盘/鼠标)   │    │   ┌──────────────────────┐   │ │
│  └───────────────┘    │   │  Language Client      │   │ │
│                       │   │  (TypeScript/Node.js) │   │ │
│  ┌───────────────┐    │   │                      │   │ │
│  │  UI 展示层     │◀───│   │  - 请求/响应映射      │   │ │
│  │  (补全/诊断/   │    │   │  - 通知转发           │   │ │
│  │   悬停/透镜等)  │    │   │  - 配置同步           │   │ │
│  └───────────────┘    │   └──────────┬───────────┘   │ │
│                       └──────────────┼────────────────┘ │
└──────────────────────────────────────┼──────────────────┘
                                       │ stdin/stdout
                                       │ (JSON-RPC 2.0)
                                       ▼
┌──────────────────────────────────────────────────────────┐
│              shadow.exe --lsp  (独立进程)                    │
│                                                          │
│  ┌─────────────────────────────────────────────────────┐ │
│  │              LSP 协议层 (lsp.shadow)                  │ │
│  │  - 帧读写 (Content-Length 分帧)                       │ │
│  │  - JSON 解析 (shadow_json_get_raw FFI)                │ │
│  │  - 方法分发 (lsp_dispatch)                            │ │
│  │  - 响应构造 (lsp_response)                            │ │
│  └──────────────────────┬──────────────────────────────┘ │
│                         │                                │
│  ┌──────────────────────▼──────────────────────────────┐ │
│  │            编译器 API 层 (compile_api.shadow)         │ │
│  │  - api_check()     编译入口 (lex→parse→tc)           │ │
│  │  - api_type_at_pos  位置类型查询                      │ │
│  │  - api_node_at_pos  位置 AST 节点查询                 │ │
│  │  - api_find_definition  定义查找                      │ │
│  │  - api_find_references  引用查找                      │ │
│  │  - api_collect_completions  补全收集                  │ │
│  │  - api_hover_info  悬停信息                           │ │
│  │  - api_sdiag_json_array  结构化诊断                   │ │
│  └──────────────────────┬──────────────────────────────┘ │
│                         │                                │
│  ┌──────────────────────▼──────────────────────────────┐ │
│  │              编译管线 (Shadow 编译器)                  │ │
│  │                                                      │ │
│  │  Lexer → Parser → TypeChecker → HIR → MIR → Codegen  │ │
│  │                                                      │ │
│  │  ┌───────┐  ┌────────┐  ┌────────────┐  ┌─────┐    │ │
│  │  │ Lexer │─▶│ Parser │─▶│TypeChecker │─▶│ HIR │    │ │
│  │  └───────┘  └────────┘  └────────────┘  └──┬──┘    │ │
│  │                                             │        │ │
│  │                                    ┌────────▼─────┐  │ │
│  │                                    │     MIR      │  │ │
│  │                                    └──────┬───────┘  │ │
│  │                                           │          │ │
│  │                                    ┌──────▼───────┐  │ │
│  │                                    │   Codegen    │  │ │
│  │                                    │ (LLVM-C API) │  │ │
│  │                                    └──────────────┘  │ │
│  └──────────────────────────────────────────────────────┘ │
│                                                          │
│  ┌─────────────────────────────────────────────────────┐ │
│  │              C++ 运行时 (shadow_runtime_minimal.cpp)  │ │
│  │  - JSON 解析原语 (shadow_json_get_raw 等)             │ │
│  │  - stdin/stdout 读写 (shadow_stdin_read_line 等)      │ │
│  │  - 文件系统操作 (shadow_file_mtime, ReadDirectoryChangesW) │ │
│  │  - GC 原语 (shadow_gc_enable/collect)                 │ │
│  │  - 互斥锁 (shadow_mutex_new/lock/unlock)              │ │
│  │  - 线程桥接 (shadow_lsp_spawn_request)                │ │
│  └─────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘
```

### 1.2 进程模型

| 进程 | 角色 | 生命周期 |
|------|------|----------|
| VSCode Extension Host | 承载 Language Client，处理 UI 交互 | 随 VSCode 启动/关闭 |
| shadow.exe --lsp | 独立的语言服务器进程，提供语言智能 | 首次打开 `.shadow` 文件时启动，VSCode 关闭时退出 |

扩展通过 VSCode 的 `LanguageClient` API 自动管理语言服务器进程的启动、通信和关闭。当用户首次打开 `.shadow` 文件时，扩展激活并启动 `shadow.exe --lsp` 子进程，建立 stdio 通信通道。

### 1.3 设计原则

1. **协议解耦**：编辑器与编译器之间仅通过标准 LSP 协议通信，互不依赖内部实现。
2. **编译器即服务**：`shadow.exe` 既是命令行编译器，也通过 `--lsp` 标志切换为长驻语言服务器，复用同一套编译管线。
3. **增量优先**：通过 LRU 缓存避免重复编译，内容未变时直接复用上一次的编译结果。
4. **保守式安全**：GC 采用保守式数据段扫描 + AnyBox 精确追踪的双重策略，确保长驻进程的内存安全。

---

## 2. 通信协议 (JSON-RPC over stdio)

### 2.1 协议层级

Language Client 与 Language Server 之间的通信基于 **LSP 3.17** 规范，底层传输使用 **JSON-RPC 2.0 over stdio**。

```
┌─────────────────────────────────────────────────┐
│              LSP 3.17 协议层                      │
│  (initialize, textDocument/*, workspace/* 等)     │
├─────────────────────────────────────────────────┤
│           JSON-RPC 2.0 消息层                     │
│  {"jsonrpc":"2.0","id":1,"method":"...","params":{}}│
├─────────────────────────────────────────────────┤
│          Content-Length 分帧传输层                 │
│  Content-Length: 1234\r\n\r\n{...JSON...}        │
├─────────────────────────────────────────────────┤
│              stdio (stdin/stdout)                 │
└─────────────────────────────────────────────────┘
```

### 2.2 消息分帧

每条 JSON-RPC 消息通过 Content-Length 头部分帧：

```
Content-Length: 156\r\n
\r\n
{"jsonrpc":"2.0","id":1,"method":"textDocument/didOpen","params":{...}}
```

**服务端帧读取流程**（`lsp_read_message`）：

1. 逐行读取 stdin，直到遇到空行（`\r\n`）
2. 解析 `Content-Length:` 头部，获取消息体长度
3. 从 stdin 精确读取 N 字节作为 JSON-RPC 消息体
4. 若在头部之前遇到 EOF，判定会话结束

**服务端帧写入流程**（`lsp_write_message`）：

1. 构造 `Content-Length: <len>\r\n\r\n` 头部
2. 将头部和 JSON-RPC 消息体通过 `shadow_stdout_write_raw` 写入 stdout
3. 写入操作受互斥锁（`lsp_write_mutex`）保护，确保多线程下输出不交错

### 2.3 消息类型

| 类型 | 方向 | 结构 | 说明 |
|------|------|------|------|
| 请求 (Request) | 双向 | `{jsonrpc, id, method, params}` | 需要响应的方法调用 |
| 响应 (Response) | 双向 | `{jsonrpc, id, result}` 或 `{jsonrpc, id, error}` | 对请求的回复 |
| 通知 (Notification) | 双向 | `{jsonrpc, method, params}` | 无需响应的事件通知 |

### 2.4 JSON 解析

服务端不依赖完整的 JSON 解析器，而是通过 C++ 运行时提供的 FFI 原语进行链式字段提取：

- `shadow_json_get_raw(json, key)` — 提取对象中指定 key 的原始 JSON 片段（支持嵌套对象/数组）
- `shadow_json_array_get(json, idx)` — 提取数组中指定索引的元素
- `shadow_string_index_of` / `shadow_substring` / `shadow_string_trim` — 字符串操作原语

这种设计避免了在 Shadow 0.3 中实现完整 JSON 解析器的复杂性，同时满足 LSP 协议的结构化数据访问需求。

### 2.5 文本同步

扩展使用 **增量同步（TextDocumentSync = 2）** 模式：

- `didOpen`：发送文档完整内容 + 版本号
- `didChange`：发送 `contentChanges` 中的范围补丁（range + text），服务端应用 splice 更新文档镜像
- `didClose`：通知文档关闭，清理文档存储

服务端追踪每个文档的版本号（`lsp_doc_versions`），用于验证编辑顺序的正确性，防止乱序变更导致状态不一致。

---

## 3. 模块结构与职责

### 3.1 扩展端模块 (TypeScript)

```
src/
├── extension.ts          # 扩展入口
├── configuration.ts      # 配置读取与同步
└── commands.ts           # 命令注册（SPK 包管理等）
```

#### extension.ts — 扩展入口

**职责**：

- 注册 `activate` / `deactivate` 生命周期钩子
- 创建 `LanguageClient` 实例，配置服务器启动命令（`shadow.exe --lsp`）
- 从 VSCode 配置读取 `shadow.compilerPath`，解析 `shadow.exe` 的实际路径
- 配置 `trace.server` 日志级别
- 注册自定义命令（SPK 包管理、刷新等）
- 启动 Language Client，建立与语言服务器的通信

**关键流程**：

```
activate(context)
  → 读取 shadow.compilerPath 配置
  → 解析 shadow.exe 路径（自动检测 / 手动指定）
  → 创建 LanguageClient (serverModule = shadow.exe, args = ["--lsp"])
  → 注册命令 (shadow.pack / shadow.unpack / shadow.list)
  → client.start()
```

### 3.2 语言服务器端模块 (Shadow)

语言服务器的核心代码位于 `shadow-0.3/src/lsp/lsp.shadow`，总计约 5200 行，是整个 LSP 实现的主体。

#### 模块职责划分

| 模块 | 文件 | 职责 |
|------|------|------|
| **协议层** | `src/lsp/lsp.shadow` | JSON-RPC 帧读写、方法分发、响应构造 |
| **编译器 API** | `src/api/compile_api.shadow` | 位置查询、定义/引用查找、补全收集、悬停信息、诊断生成 |
| **词法分析** | `src/lexer/lexer.shadow` | 源码 → Token 流 |
| **语法分析** | `src/parser/parser.shadow` | Token 流 → AST（含错误恢复） |
| **类型检查** | `src/type_checker/type_checker.shadow` | AST → 类型检查 + 符号表 |
| **类型签名** | `src/type_checker/signatures.shadow` | 函数签名推断 |
| **HIR** | `src/hir/hir.shadow` | AST → 高级中间表示 |
| **MIR** | `src/mir/mir.shadow` | HIR → 中级中间表示 |
| **代码生成** | `src/codegen/codegen.shadow` | MIR → LLVM Module（LLVM-C API） |
| **运行时** | `src/runtime/runtime.shadow` | 运行时函数（GC、IO、字符串等） |
| **C++ 运行时** | `runtime_cpp/shadow_runtime_minimal.cpp` | FFI 原语、文件系统、线程、GC 底层 |

#### LSP 协议层内部结构

`lsp.shadow` 内部按功能分为以下区域：

```
lsp.shadow
│
├── FFI 声明区
│   ├── stdin/stdout 读写 (lsp_rt_read_line, lsp_rt_write_raw)
│   ├── JSON 解析 (lsp_rt_json_raw, lsp_rt_arr_get)
│   ├── 字符串操作 (lsp_rt_substring, lsp_rt_trim, lsp_rt_index_of)
│   └── GC 控制 (lsp_rt_gc_enable, lsp_rt_gc_collect)
│
├── 工具函数区
│   ├── JSON 工具 (lsp_json_get, lsp_json_str, lsp_json_unescape)
│   ├── 响应构造 (lsp_response, lsp_error)
│   ├── URI 转换 (lsp_uri_to_path)
│   └── 数字解析 (lsp_atoi, lsp_digit)
│
├── 文档存储区
│   ├── lsp_doc_put_v / lsp_doc_get    # 文档内容存储（含版本号）
│   ├── lsp_doc_get_version            # 版本号查询
│   ├── lsp_doc_rename / lsp_doc_remove  # 文件重命名/删除处理
│   └── lsp_find_word_ranges           # 源码扫描查找标识符范围
│
├── 编译缓存区
│   ├── lsp_src_hash                   # djb2 源码哈希
│   ├── lsp_compile_cached             # 内容感知增量编译入口
│   ├── lsp_cache_stats                # 缓存统计
│   └── 32 槽 LRU 数组                  # (uri, src, prog, ctx, tokens, ...)
│
├── 消息处理区 (Handlers)
│   ├── lsp_handle_initialize          # 初始化
│   ├── lsp_handle_hover               # 悬停
│   ├── lsp_handle_definition          # 跳转定义
│   ├── lsp_handle_completion          # 代码补全
│   ├── lsp_handle_references          # 查找引用
│   ├── lsp_handle_rename              # 重命名
│   ├── ... (55+ 个 handler)
│   └── lsp_handle_workspace_diagnostic  # 工作区诊断
│
├── 服务端→客户端通知区
│   ├── lsp_publish_diagnostics        # 推送诊断
│   ├── lsp_send_show_message          # 显示消息
│   ├── lsp_send_log_message           # 日志消息
│   ├── lsp_send_show_message_request  # 消息请求（带按钮）
│   ├── lsp_send_show_document         # 打开/聚焦文档
│   ├── lsp_send_telemetry             # 遥测事件
│   ├── lsp_send_refresh               # 刷新通知（4种）
│   ├── lsp_progress_create/report/end # 进度报告
│   └── lsp_request_workspace_folders  # 拉取工作区文件夹
│
├── 文件监听区
│   ├── lsp_track_imports              # 记录 import 文件
│   ├── lsp_poll_watched_files         # 轮询 mtime 检测变更
│   ├── lsp_poll_native_fs_changes     # 原生 fs 变更轮询
│   └── lsp_remove_watched_for_doc     # 清理监听条目
│
├── 方法分发区
│   └── lsp_dispatch                   # 方法名匹配 → 调用对应 handler
│
└── 主循环
    ├── lsp_run                        # 长驻循环：读取→分发→写入
    ├── lsp_maybe_gc                   # GC 节流触发
    └── lsp_poll_watched_files         # 每次迭代前检查文件变更
```

---

## 4. 数据流

### 4.1 完整数据流图

以下展示从用户文本编辑到 UI 更新的完整数据流：

```
用户在 VSCode 中编辑 .shadow 文件
        │
        ▼
┌───────────────────┐
│   VSCode 编辑器    │  检测到文本变更
└───────┬───────────┘
        │
        ▼
┌───────────────────┐
│  Language Client   │  将变更转换为 LSP 通知
│  (TypeScript)      │  
│                    │  构造 JSON-RPC 通知:
│                    │  {
│                    │    "jsonrpc":"2.0",
│                    │    "method":"textDocument/didChange",
│                    │    "params":{
│                    │      "textDocument":{"uri":"file:///...","version":2},
│                    │      "contentChanges":[{"range":{...},"text":"..."}]
│                    │    }
│                    │  }
└───────┬───────────┘
        │  通过 stdin 写入（Content-Length 分帧）
        ▼
┌───────────────────┐
│  shadow.exe --lsp     │  语言服务器进程
│                    │
│  ① 帧读取          │  lsp_read_message()
│     读取 Content-Length 头
│     读取 N 字节 JSON 体
│                    │
│  ② 方法分发         │  lsp_dispatch(method, body)
│     匹配 "textDocument/didChange"
│     → lsp_handle_did_change(uri, text, version)
│                    │
│  ③ 增量补丁应用     │  将 contentChanges 的 range 补丁
│     splice 到文档镜像 (lsp_doc_srcs)
│                    │
│  ④ 缓存检查         │  lsp_compile_cached(uri, src)
│     计算 src 的 djb2 哈希
│     遍历 32 槽 LRU：
│       哈希匹配 + str_eq 确认
│     ├─ 命中 → 复用缓存的 CompileResult (跳过编译)
│     └─ 未命中 → 调用 api_check(src) 重新编译
│                    │
│  ⑤ 编译管线         │  api_check(src)
│     Lexer:   src → Token[]
│     Parser:  Token[] → AST (Program)
│     TypeChecker: AST → 类型检查 + 符号表
│     结果封装为 CompileResult:
│       { prog, ctx, tokens, diags, pos_index, ... }
│                    │
│  ⑥ 诊断推送         │  lsp_publish_diagnostics(uri)
│     从 CompileResult 提取诊断数组
│     构造 publishDiagnostics 通知:
│     {
│       "jsonrpc":"2.0",
│       "method":"textDocument/publishDiagnostics",
│       "params":{"uri":"...","diagnostics":[...],"version":2}
│     }
│                    │
│  ⑦ import 链诊断    │  lsp_publish_import_diagnostics(r, uri)
│     遍历 import 文件，独立编译
│     为每个 import 文件推送诊断
│                    │
│  ⑧ 文件监听更新     │  lsp_track_imports(r, uri)
│     记录 import 文件路径和 mtime
│                    │
│  ⑨ GC 节流          │  lsp_maybe_gc()
│     前 3 次每次触发，之后每 30 次触发
│                    │
│  ⑩ 响应写入         │  lsp_write_message(notifications)
│     通过 stdout 写回（Content-Length 分帧）
│     互斥锁保护写入
└───────┬───────────┘
        │  通过 stdout 读取（Content-Length 分帧）
        ▼
┌───────────────────┐
│  Language Client   │  解析 JSON-RPC 响应
│  (TypeScript)      │  将 publishDiagnostics 映射为
│                    │  VSCode Diagnostics API
└───────┬───────────┘
        │
        ▼
┌───────────────────┐
│   VSCode 编辑器    │  在编辑器中显示
│                    │  - 错误/警告波浪线
│                    │  - 问题面板条目
└───────────────────┘
```

### 4.2 请求-响应数据流示例（代码补全）

```
用户输入 "ad" 并按 Ctrl+Space
        │
        ▼
VSCode → Language Client:
  请求 textDocument/completion
  {
    "jsonrpc":"2.0", "id":5,
    "method":"textDocument/completion",
    "params":{
      "textDocument":{"uri":"file:///C:/proj/main.shadow"},
      "position":{"line":10,"character":5}
    }
  }
        │
        ▼
Language Client → shadow.exe (via stdin)
        │
        ▼
shadow.exe --lsp:
  ① lsp_dispatch("textDocument/completion", body)
  ② 提取 uri, line, character
  ③ lsp_compile_cached(uri, src) → 获取 CompileResult
  ④ 检测补全上下文:
     - 提取光标前缀 "ad"
     - 检测是否为成员补全 (expr. 模式)
     - 检测是否为结构体字面量上下文
  ⑤ api_collect_completions(r, line, col):
     - 函数补全 (含 snippet insertText)
     - 结构体/枚举补全
     - 关键字补全
     - 类型名补全
     - 局部变量/参数补全
     - 跨文件 import 符号合并
  ⑥ 前缀过滤: starts_with("ad")
  ⑦ sortText 排序:
     "0" = 局部变量/参数
     "1" = 函数/全局变量
     "2" = 结构体/枚举
     "3" = 关键字
     "4" = 类型
  ⑧ 构造 CompletionList JSON 响应
        │
        ▼
shadow.exe → Language Client (via stdout):
  {
    "jsonrpc":"2.0", "id":5,
    "result":{
      "isIncomplete":false,
      "items":[
        {"label":"add","kind":3,"detail":"fn add(a: int, b: int) -> int",
         "insertText":"add(${1:a}, ${2:b})","insertTextFormat":2,
         "sortText":"1"},
        ...
      ]
    }
  }
        │
        ▼
Language Client → VSCode:
  显示补全列表
```

---

## 5. LSP 服务器能力

`shadow.exe --lsp` 在 `initialize` 响应中声明以下能力。完整的方法列表请参阅 [LSP 接口文档](LSP_INTERFACE.md)。

### 5.1 能力声明总览

| 能力 | 值 | 说明 |
|------|-----|------|
| `textDocumentSync` | `2` | 增量同步 |
| `hoverProvider` | `true` | 悬停提示 |
| `definitionProvider` | `true` | 跳转定义 |
| `completionProvider` | `{resolveProvider:true, triggerCharacters:["."," "]}` | 代码补全 + resolve |
| `referencesProvider` | `true` | 查找引用 |
| `renameProvider` | `{prepareProvider:true}` | 重命名 + prepareRename |
| `documentSymbolProvider` | `true` | 文档符号 |
| `semanticTokensProvider` | `{legend:{...}, full:{delta:true}, range:true}` | 语义 Token（完整/增量/范围） |
| `signatureHelpProvider` | `{triggerCharacters:["(",","]}` | 签名帮助 |
| `documentHighlightProvider` | `true` | 文档高亮 |
| `foldingRangeProvider` | `true` | 折叠范围 |
| `workspaceSymbolProvider` | `true` | 工作区符号 |
| `inlayHintProvider` | `{resolveProvider:true}` | 内联提示 + resolve |
| `declarationProvider` | `true` | 跳转声明 |
| `typeDefinitionProvider` | `true` | 类型定义 |
| `implementationProvider` | `true` | 实现跳转 |
| `documentFormattingProvider` | `true` | 全文格式化 |
| `documentRangeFormattingProvider` | `true` | 范围格式化 |
| `documentOnTypeFormattingProvider` | `{firstTriggerCharacter:"}", moreTriggerCharacters:[";",":"]}` | 输入时格式化 |
| `selectionRangeProvider` | `true` | 选区扩展 |
| `documentLinkProvider` | `{resolveProvider:true}` | 文档链接 + resolve |
| `linkedEditingRangeProvider` | `true` | 联动编辑 |
| `monikerProvider` | `true` | 符号唯一标识 |
| `documentColorProvider` | `true` | 颜色预览 |
| `callHierarchyProvider` | `true` | 调用层次 |
| `typeHierarchyProvider` | `true` | 类型层次 |
| `codeActionProvider` | `{resolveProvider:true}` | 代码操作 + resolve |
| `codeLensProvider` | `{resolveProvider:true}` | 代码透镜 + resolve |
| `executeCommandProvider` | `{commands:["shadow.showReferences","shadow.formatDocument","shadow.applyEdit"]}` | 命令执行 |
| `diagnosticProvider` | `{interFileDependencies:true, workspaceDiagnostics:true}` | 拉取式诊断 |
| `inlineValueProvider` | `true` | 内联值 |
| `inlineCompletionProvider` | `true` | 内联补全 |
| `window.showDocument` | `{support:true}` | 服务端请求打开文档 |
| `workspace.workspaceFolders` | `{supported:true, changeNotifications:true}` | 工作区文件夹 |
| `workspace.fileOperations` | `{willCreate, didCreate, willRename, didRename, willDelete, didDelete}` | 文件操作 |

### 5.2 LSP 方法统计

服务端实现了 **55+ 项 LSP 方法**，覆盖 LSP 3.17 规范的核心功能集：

| 类别 | 方法数 | 示例 |
|------|--------|------|
| 文档生命周期 | 9 | initialize, didOpen, didChange, didSave, willSave, willSaveWaitUntil, didClose, shutdown, exit |
| 跳转导航 | 5 | definition, declaration, typeDefinition, implementation, references |
| 智能提示 | 7 | hover, completion, completionItem/resolve, signatureHelp, inlayHint, inlayHint/resolve, inlineCompletion |
| 诊断 | 3 | publishDiagnostics(推送), diagnostic(拉取), workspace/diagnostic |
| 重构 | 9 | rename, prepareRename, codeAction, codeAction/resolve, codeLens, codeLens/resolve, formatting, rangeFormatting, onTypeFormatting |
| 导航 | 9 | documentSymbol, workspaceSymbol, workspaceSymbol/resolve, foldingRange, documentHighlight, selectionRange, documentLink, documentLink/resolve, colorPresentation |
| 类型/调用层次 | 5 | prepareTypeHierarchy, supertypes, subtypes, prepareCallHierarchy, incomingCalls, outgoingCalls |
| 语义 Token | 3 | semanticTokens/full, semanticTokens/full/delta, semanticTokens/range |
| 颜色 | 2 | documentColor, colorPresentation |
| 文件操作 | 6 | willCreateFiles, didCreateFiles, willRenameFiles, didRenameFiles, willDeleteFiles, didDeleteFiles |
| 其他 | 4 | linkedEditingRange, moniker, inlineValue, documentLink |
| 工作区 | 5 | configuration, didChangeConfiguration, didChangeWatchedFiles, workspaceFolders, didChangeWorkspaceFolders |
| 自定义 | 7+ | shadow/cacheStats, shadow/memStats, shadow/docVersion, shadow/triggerRefresh, shadow/testProgress, shadow/testShowDocument, shadow/testTelemetry |

---

## 6. GC 与缓存架构

### 6.1 增量编译缓存（32 槽 LRU）

语言服务器是长驻进程，每次文档变更都会触发编译。为了避免重复编译相同内容，服务端实现了基于 LRU（最近最少使用）的增量编译缓存。

#### 缓存结构

由于 Shadow 0.2 编译器的限制（全局变量数量有限、any 数组元素的结构追加/赋值会损坏堆内存），缓存采用**数组化存储**方案——将 `CompileResult` 的每个字段分别存入独立的全局 any 数组：

```
全局数组（每个 32 槽）:
┌─────────────────────┬──────┬──────┬──────┬─────┬──────┬─────┐
│ lsp_cache_uris      │ uri0 │ uri1 │ uri2 │ ... │ uri31│     │
│ lsp_cache_srcs      │ src0 │ src1 │ src2 │ ... │ src31│     │
│ lsp_cache_progs     │ prog0│ prog1│ prog2│ ... │ prog31│    │  ← Program (AST)
│ lsp_cache_ctxs      │ ctx0 │ ctx1 │ ctx2 │ ... │ ctx31│     │  ← CompileContext
│ lsp_cache_tokens    │ tok0 │ tok1 │ tok2 │ ... │ tok31│     │  ← Token[]
│ lsp_cache_diags     │ dg0  │ dg1  │ dg2  │ ... │ dg31 │     │  ← 诊断字符串数组
│ lsp_cache_diag_objs │ dgo0 │ dgo1 │ dgo2 │ ... │ dgo31│     │  ← Diagnostic 对象数组
│ lsp_cache_pos_index │ pi0  │ pi1  │ pi2  │ ... │ pi31 │     │  ← PosNode 位置索引
│ lsp_cache_err_counts│ ec0  │ ec1  │ ec2  │ ... │ ec31 │     │  ← 错误计数
│ lsp_cache_stages    │ st0  │ st1  │ st2  │ ... │ st31 │     │  ← 编译阶段
│ lsp_cache_oks       │ ok0  │ ok1  │ ok2  │ ... │ ok31 │     │  ← 编译是否成功
│ lsp_cache_valids    │ v0   │ v1   │ v2   │ ... │ v31  │     │  ← 槽是否有效
│ lsp_cache_hashes    │ h0   │ h1   │ h2   │ ... │ h31  │     │  ← djb2 源码哈希
└─────────────────────┴──────┴──────┴──────┴─────┴──────┴─────┘
```

仅用 13 个全局数组变量即可存储 32 个编译结果（而非 32×13=416 个标量变量）。

#### 缓存查找流程

```
lsp_compile_cached(uri, src)
  │
  ├─ ① 计算源码哈希: h = djb2(src)
  │
  ├─ ② 遍历 32 槽:
  │     for i in 0..32:
  │       if valids[i] && hashes[i] == h:
  │         if str_eq(uris[i], uri) && str_eq(srcs[i], src):
  │           → 缓存命中！
  │           从数组重建 CompileResult
  │           更新 LRU 顺序（移到最前面）
  │           cache_hits++
  │           return CompileResult
  │
  ├─ ③ 缓存未命中:
  │     result = api_check(src)  ← 完整编译管线
  │     选择淘汰槽（LRU 最久未使用）
  │     将 result 的各字段写入数组
  │     recompiles++
  │     return result
  │
  └─ ④ GC 节流:
        lsp_maybe_gc()
```

**哈希加速**：32 槽遍历时，先用 O(1) 整数比较（djb2 哈希）过滤不匹配的槽，仅当哈希匹配时才做 O(n) 的 `str_eq` 确认（处理哈希碰撞），大幅减少字符串比较开销。

#### 缓存失效时机

| 事件 | 失效行为 |
|------|----------|
| `didChange` | 当前 URI 的缓存槽标记为 invalid |
| `didChangeWatchedFiles` | 受影响 URI 及其依赖文档的缓存失效 |
| `didRenameFiles` | 旧 URI 缓存失效，内容迁移到新 URI |
| `didDeleteFiles` | 对应 URI 的缓存和文档存储清除 |
| 文件 mtime 变更（轮询检测） | 失效依赖该文件的所有文档缓存 |
| 原生 fs 变更（ReadDirectoryChangesW） | 失效受影响 URI 及其依赖文档的缓存 |

### 6.2 GC（垃圾回收）架构

`shadow.exe` 由 Shadow 0.2 编译器生成，未发射显式 GC 根注册。长驻 LSP 进程中，全局 any 变量引用的对象需要被 GC 正确追踪，否则会被误回收导致崩溃。

#### 三层 GC 根保护策略

```
┌──────────────────────────────────────────────────────────┐
│                    GC 根保护策略                           │
│                                                          │
│  ① AnyBox 精确追踪 (kind==3)                             │
│     ┌──────────────────────────────────────┐            │
│     │ 全局 any 变量 → AnyBox (堆上装箱)      │            │
│     │   .value 字段被 GC 精确追踪            │            │
│     │   GC 可递归扫描 value 引用的对象       │            │
│     └──────────────────────────────────────┘            │
│                                                          │
│  ② 全局根注册 (shadow_gc_global_root_set)                │
│     ┌──────────────────────────────────────┐            │
│     │ codegen 对全局指针变量发射             │            │
│     │ shadow_gc_global_root_set 指令         │            │
│     │ → 注册为持久 GC 根 (replace 语义)      │            │
│     └──────────────────────────────────────┘            │
│                                                          │
│  ③ 保守式数据段扫描 (lsp_rt_gc_init_conservative)        │
│     ┌──────────────────────────────────────┐            │
│     │ lsp_run 启动时注册进程模块镜像         │            │
│     │ 为保守根区域                            │            │
│     │ → GC 扫描 .data/.bss 段中的指针值      │            │
│     │   gc_trace_child 过滤非 GC 对象指针    │            │
│     │   安全无崩溃                            │            │
│     └──────────────────────────────────────┘            │
└──────────────────────────────────────────────────────────┘
```

#### GC 节流策略

保守式 GC 在长驻会话中存在误回收风险。为平衡内存回收与稳定性，采用节流策略：

```
lsp_maybe_gc():
  gc_calls++
  
  if gc_safe_mode == 1:     # 工作区扫描等敏感操作期间
    return                   # 完全不触发 GC
  
  if gc_calls <= 3:          # 前 3 次每次触发
    → 执行 major GC
  elif gc_calls % 30 == 0:   # 之后每 30 次触发一次
    → 执行 major GC
  else:
    return                   # 跳过
```

- **safe_mode**：在工作区符号扫描等批量编译期间设置 `lsp_gc_safe_mode = 1`，完全跳过 GC，避免保守式扫描误回收批量编译的临时对象。
- **前 3 次必触发**：确保早期编译的临时对象能被及时回收（此时前一轮编译的临时对象已成垃圾）。
- **之后每 30 次**：平衡收集频率与崩溃风险。

#### GC 统计

通过 `shadow/memStats` 自省方法可查询 GC 统计：

- `lsp_rounds`：编译轮次总数（命中 + 未命中）
- `lsp_gc_collects`：已触发的 GC 回收次数
- `lsp_gc_calls`：GC 检查调用次数
- `lsp_recompiles`：实际重编译次数
- `lsp_cache_hits`：缓存命中次数

### 6.3 线程安全

P12 引入了互斥锁基础设施，为多线程并发做准备：

| 互斥锁 | 保护对象 | 当前状态 |
|--------|----------|----------|
| `lsp_compile_mutex` | `api_check` 全局编译状态 | 同步模式下无竞争 |
| `lsp_write_mutex` | stdout 输出（帧写入） | 已启用，确保输出原子性 |

多线程请求处理基础设施（`shadow_lsp_spawn_request`）已就绪，当前保持同步模式以确保稳定性，供 0.4 自举后启用。

---

## 7. 文件监听机制

语言服务器需要感知编辑器外部的文件变更（如通过其他编辑器修改文件、git pull 等），以及 import 链中文件的变更。服务端实现了双层文件监听机制。

### 7.1 原生文件系统监听（ReadDirectoryChangesW）

**C++ 运行时层**（`shadow_runtime_minimal.cpp`）：

| API | 说明 |
|-----|------|
| `shadow_fs_watch_start(path)` | 启动后台线程监控指定目录（Windows `ReadDirectoryChangesW` + overlapped I/O） |
| `shadow_fs_watch_poll()` | 返回累积变更事件 JSON：`[{"path":"...","event":1},...]` |
| `shadow_fs_watch_stop()` | 停止所有监控线程，释放句柄 |

**Shadow 层**（`lsp.shadow`）：

```
lsp_run 主循环每次迭代:
  │
  ├─ lsp_poll_native_fs_changes()
  │    │
  │    ├─ events = shadow_fs_watch_poll()
  │    │   获取原生 fs 变更事件列表
  │    │
  │    ├─ for each event:
  │    │   提取变更文件路径
  │    │   查找依赖该文件的所有已打开文档
  │    │   失效受影响 URI 及其依赖文档的缓存
  │    │
  │    └─ 若有变更:
  │        lsp_send_refresh_on_change()
  │        → 发送 4 个 refresh 通知:
  │          - workspace/semanticTokens/refresh
  │          - workspace/inlayHint/refresh
  │          - workspace/codeLens/refresh
  │          - workspace/diagnostic/refresh
  │
  ├─ lsp_read_message()  ← 读取并处理下一条 LSP 消息
  │
  └─ lsp_poll_watched_files()  ← mtime 轮询（补充机制）
```

### 7.2 mtime 轮询（补充机制）

作为原生监听的补充，服务端还维护一个 import 文件追踪表，通过 mtime 轮询检测变更：

```
lsp_track_imports(r, uri):
  │
  ├─ 从 CompileResult 提取 import 列表
  ├─ 对每个 import 文件:
  │    解析路径（四级回退：直接 → .shadow 扩展 → 相对目录 → workspace root）
  │    记录 mtime = shadow_file_mtime(path)
  │    存入全局追踪表:
  │      lsp_watched_paths[i] = path
  │      lsp_watched_mtimes[i] = mtime
  │      lsp_watched_doc_uris[i] = uri (依赖该文件的文档)
  │
  └─ 下次 lsp_poll_watched_files() 时:
       对比当前 mtime 与记录的 mtime
       若变化 → 失效依赖文档的缓存
```

### 7.3 import 路径解析

文件监听和跨文件功能依赖准确的 import 路径解析。`lsp_resolve_import_path` 实现四级回退：

```
lsp_resolve_import_path(imp_path, current_uri):
  │
  ├─ ① 直接读取 imp_path
  │    若文件存在 → 返回 imp_path
  │
  ├─ ② 加 .shadow 扩展名
  │    imp_path + ".shadow"
  │    若文件存在 → 返回
  │
  ├─ ③ 相对当前文件目录
  │    dirname(current_uri) + "/" + imp_path
  │    若文件存在 → 返回
  │
  └─ ④ 相对 workspace root
       workspace_root + "/" + imp_path
       若文件存在 → 返回
       否则 → 返回 imp_path (原始路径)
```

### 7.4 文件操作生命周期

服务端声明了 `workspace.fileOperations` 能力，支持文件创建/重命名/删除的生命周期感知：

| 方法 | 类型 | 服务端行为 |
|------|------|-----------|
| `willCreateFiles` | 请求 | 返回 null（允许创建，不附加编辑） |
| `didCreateFiles` | 通知 | 无操作 |
| `willRenameFiles` | 请求 | 返回 null（允许重命名） |
| `didRenameFiles` | 通知 | 迁移文档存储（旧 URI → 新 URI），失效旧缓存，迁移版本号 |
| `willDeleteFiles` | 请求 | 返回 null（允许删除） |
| `didDeleteFiles` | 通知 | 从文档存储中移除对应 URI，清理缓存和文件监听条目 |

### 7.5 刷新通知

当检测到文件变更时，服务端主动发送 4 个 refresh 通知，触发客户端重新拉取相关数据：

```
lsp_send_refresh_on_change():
  ├─ lsp_send_refresh("workspace/semanticTokens/refresh")  # 重新拉取语义 Token
  ├─ lsp_send_refresh("workspace/inlayHint/refresh")       # 重新拉取内联提示
  ├─ lsp_send_refresh("workspace/codeLens/refresh")        # 重新拉取代码透镜
  └─ lsp_send_refresh("workspace/diagnostic/refresh")      # 重新拉取诊断
```

每个 refresh 通知是无需 id 的 JSON-RPC 通知：

```json
{"jsonrpc":"2.0","method":"workspace/diagnostic/refresh","params":null}
```

客户端收到后，会重新发送对应的 `textDocument/semanticTokens/full`、`textDocument/inlayHint`、`textDocument/codeLens`、`textDocument/diagnostic` 请求，获取最新数据。

---

## 附录：架构演进历史

| 阶段 | 主要改进 |
|------|----------|
| LSP-1~LSP-6 | 基础 LSP 闭环：initialize/hover/definition/completion/diagnostics/documentSymbol |
| LSP-7 | JSON-RPC over stdio 长驻进程 |
| LSP-8 | GC 修复：保守式数据段扫描 + AnyBox kind==3 精确追踪 |
| P0~P2 | 完整 LSP 核心：references/rename/semanticTokens/foldingRange/inlayHint/workspaceSymbol |
| P3 | declaration/typeDefinition/implementation/formatting/codeAction/codeLens/completionItem/resolve/semanticTokens/range/willSave/didSave |
| P4 | rangeFormatting/onTypeFormatting/selectionRange/documentLink/linkedEditingRange/moniker/documentColor/callHierarchy |
| P5 | codeAction newText 修复/executeCommand/formatting 运算符空格/hover 文档注释/completion 链式/selectionRange 递归/applyEdit/documentColor 颜色识别 |
| P6 | diagnostic(pull)/semanticTokens/delta/inlineValue/inlineCompletion/文件操作生命周期 |
| P7 | colorPresentation/codeLens/resolve/inlayHint/resolve/文件生命周期缓存失效/linkedEditingRange 改进/文档版本追踪 |
| P8 | completion snippet/hover 多行/signatureHelp 文档/completionItem/resolve 增强/sortText 排序 |
| P9 | 结构体字面量补全/definition 支持字段和变体/hover 变量上下文/codeAction/resolve 文档/workspaceSymbol 跨文件搜索 |
| P10 | LRU 8 槽/递归工作区扫描/扩展 configuration/import 路径解析/多文件诊断推送/mtime 轮询文件监听 |
| P11 | typeHierarchy/workspaceSymbol/resolve/semanticTokens/delta 增量/跨文件补全/跨文件 rename/codeAction 扩展/原生 fs 监听 |
| P12 | LRU 32 槽数组化/互斥锁/多线程基础设施 |
| P13 | workspace/diagnostic/refresh 通知/进度报告/GC 节流 |
| P15~P19 | $/cancelRequest/$/setTrace/$/logTrace/showMessageRequest/showDocument/telemetry/workspaceFolders 拉取/SPK 导入解析/诊断版本追踪/GC 节流优化 |
