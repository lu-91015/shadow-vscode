# LSP 接口文档

> 本文档完整记录 `shadow.exe --lsp` 语言服务器实现的所有 LSP 方法，按功能类别分组，包含方法签名、参数、响应格式和实现说明。

---

## 目录

1. [文档生命周期](#1-文档生命周期)
2. [跳转导航](#2-跳转导航)
3. [智能提示](#3-智能提示)
4. [诊断](#4-诊断)
5. [重构](#5-重构)
6. [导航与符号](#6-导航与符号)
7. [类型层次](#7-类型层次)
8. [调用层次](#8-调用层次)
9. [语义 Token](#9-语义-token)
10. [颜色](#10-颜色)
11. [文件操作](#11-文件操作)
12. [联动编辑与标识符](#12-联动编辑与标识符)
13. [工作区](#13-工作区)
14. [窗口](#14-窗口)
15. [进度报告](#15-进度报告)
16. [协议控制](#16-协议控制)
17. [自定义方法](#17-自定义方法)
18. [SPK 包管理命令](#18-spk-包管理命令)

---

## 方法总览

服务端共实现 **55+ 项 LSP 方法**，以下为完整列表：

| 编号 | 方法 | 类型 | 状态 |
|------|------|------|------|
| 1 | `initialize` | 请求 | ✅ |
| 2 | `initialized` | 通知 | ✅ |
| 3 | `shutdown` | 请求 | ✅ |
| 4 | `exit` | 通知 | ✅ |
| 5 | `textDocument/didOpen` | 通知 | ✅ |
| 6 | `textDocument/didChange` | 通知 | ✅ |
| 7 | `textDocument/didClose` | 通知 | ✅ |
| 8 | `textDocument/didSave` | 通知 | ✅ |
| 9 | `textDocument/willSave` | 通知 | ✅ |
| 10 | `textDocument/willSaveWaitUntil` | 请求 | ✅ |
| 11 | `textDocument/definition` | 请求 | ✅ |
| 12 | `textDocument/declaration` | 请求 | ✅ |
| 13 | `textDocument/typeDefinition` | 请求 | ✅ |
| 14 | `textDocument/implementation` | 请求 | ✅ |
| 15 | `textDocument/references` | 请求 | ✅ |
| 16 | `textDocument/hover` | 请求 | ✅ |
| 17 | `textDocument/completion` | 请求 | ✅ |
| 18 | `completionItem/resolve` | 请求 | ✅ |
| 19 | `textDocument/signatureHelp` | 请求 | ✅ |
| 20 | `textDocument/inlayHint` | 请求 | ✅ |
| 21 | `inlayHint/resolve` | 请求 | ✅ |
| 22 | `textDocument/inlineCompletion` | 请求 | ✅ |
| 23 | `textDocument/publishDiagnostics` | 通知（推送） | ✅ |
| 24 | `textDocument/diagnostic` | 请求（拉取） | ✅ |
| 25 | `workspace/diagnostic` | 请求 | ✅ |
| 26 | `textDocument/rename` | 请求 | ✅ |
| 27 | `textDocument/prepareRename` | 请求 | ✅ |
| 28 | `textDocument/codeAction` | 请求 | ✅ |
| 29 | `codeAction/resolve` | 请求 | ✅ |
| 30 | `textDocument/codeLens` | 请求 | ✅ |
| 31 | `codeLens/resolve` | 请求 | ✅ |
| 32 | `textDocument/formatting` | 请求 | ✅ |
| 33 | `textDocument/rangeFormatting` | 请求 | ✅ |
| 34 | `textDocument/onTypeFormatting` | 请求 | ✅ |
| 35 | `textDocument/documentSymbol` | 请求 | ✅ |
| 36 | `workspace/symbol` | 请求 | ✅ |
| 37 | `workspaceSymbol/resolve` | 请求 | ✅ |
| 38 | `textDocument/foldingRange` | 请求 | ✅ |
| 39 | `textDocument/documentHighlight` | 请求 | ✅ |
| 40 | `textDocument/selectionRange` | 请求 | ✅ |
| 41 | `textDocument/documentLink` | 请求 | ✅ |
| 42 | `documentLink/resolve` | 请求 | ✅ |
| 43 | `textDocument/prepareTypeHierarchy` | 请求 | ✅ |
| 44 | `typeHierarchy/supertypes` | 请求 | ✅ |
| 45 | `typeHierarchy/subtypes` | 请求 | ✅ |
| 46 | `textDocument/prepareCallHierarchy` | 请求 | ✅ |
| 47 | `callHierarchy/incomingCalls` | 请求 | ✅ |
| 48 | `callHierarchy/outgoingCalls` | 请求 | ✅ |
| 49 | `textDocument/semanticTokens/full` | 请求 | ✅ |
| 50 | `textDocument/semanticTokens/full/delta` | 请求 | ✅ |
| 51 | `textDocument/semanticTokens/range` | 请求 | ✅ |
| 52 | `textDocument/documentColor` | 请求 | ✅ |
| 53 | `textDocument/colorPresentation` | 请求 | ✅ |
| 54 | `workspace/willCreateFiles` | 请求 | ✅ |
| 55 | `workspace/didCreateFiles` | 通知 | ✅ |
| 56 | `workspace/willRenameFiles` | 请求 | ✅ |
| 57 | `workspace/didRenameFiles` | 通知 | ✅ |
| 58 | `workspace/willDeleteFiles` | 请求 | ✅ |
| 59 | `workspace/didDeleteFiles` | 通知 | ✅ |
| 60 | `textDocument/linkedEditingRange` | 请求 | ✅ |
| 61 | `textDocument/moniker` | 请求 | ✅ |
| 62 | `textDocument/inlineValue` | 请求 | ✅ |
| 63 | `workspace/didChangeWatchedFiles` | 通知 | ✅ |
| 64 | `workspace/configuration` | 请求 | ✅ |
| 65 | `workspace/didChangeConfiguration` | 通知 | ✅ |
| 66 | `workspace/didChangeWorkspaceFolders` | 通知 | ✅ |
| 67 | `workspace/executeCommand` | 请求 | ✅ |
| 68 | `workspace/applyEdit` | 请求（服务端→客户端） | ✅ |
| 69 | `window/showMessage` | 通知（服务端→客户端） | ✅ |
| 70 | `window/showMessageRequest` | 请求（服务端→客户端） | ✅ |
| 71 | `window/logMessage` | 通知（服务端→客户端） | ✅ |
| 72 | `window/showDocument` | 请求（服务端→客户端） | ✅ |
| 73 | `telemetry/event` | 通知（服务端→客户端） | ✅ |
| 74 | `$/progress` | 通知（服务端→客户端） | ✅ |
| 75 | `window/workDoneProgress/create` | 请求（服务端→客户端） | ✅ |
| 76 | `window/workDoneProgress/cancel` | 通知（客户端→服务端） | ✅ |
| 77 | `$/cancelRequest` | 通知 | ✅ |
| 78 | `$/setTrace` | 通知 | ✅ |
| 79 | `$/logTrace` | 通知（服务端→客户端） | ✅ |
| 80 | `workspace/semanticTokens/refresh` | 通知（服务端→客户端） | ✅ |
| 81 | `workspace/inlayHint/refresh` | 通知（服务端→客户端） | ✅ |
| 82 | `workspace/codeLens/refresh` | 通知（服务端→客户端） | ✅ |
| 83 | `workspace/diagnostic/refresh` | 通知（服务端→客户端） | ✅ |
| 84 | `shadow/cacheStats` | 请求 | ✅ |
| 85 | `shadow/memStats` | 请求 | ✅ |
| 86 | `shadow/docVersion` | 请求 | ✅ |
| 87 | `shadow/triggerRefresh` | 请求 | ✅ |
| 88 | `shadow/testProgress` | 请求 | ✅ |
| 89 | `shadow/testShowDocument` | 请求 | ✅ |
| 90 | `shadow/testTelemetry` | 请求 | ✅ |

---

## 1. 文档生命周期

### 1.1 initialize

**方法**: `initialize`（请求）

**说明**: 语言服务器初始化握手。服务端返回能力声明，并提取 workspaceFolders / rootUri 供后续跨文件功能使用。

**请求参数**:
```jsonc
{
  "processId": 12345,
  "rootUri": "file:///C:/proj",
  "workspaceFolders": [
    { "uri": "file:///C:/proj", "name": "proj" }
  ],
  "capabilities": {
    "workspace": { "workspaceFolders": true },
    "window": { "showDocument": { "support": true } }
  }
}
```

**响应**:
```jsonc
{
  "capabilities": {
    "textDocumentSync": 2,
    "hoverProvider": true,
    "definitionProvider": true,
    "completionProvider": {
      "resolveProvider": true,
      "triggerCharacters": [".", " "]
    },
    "referencesProvider": true,
    "renameProvider": { "prepareProvider": true },
    "documentSymbolProvider": true,
    "semanticTokensProvider": {
      "legend": {
        "tokenTypes": ["keyword","variable","function","struct","enum","string","number","type","comment"],
        "tokenModifiers": []
      },
      "full": { "delta": true },
      "range": true
    },
    "signatureHelpProvider": { "triggerCharacters": ["(", ","] },
    "documentHighlightProvider": true,
    "foldingRangeProvider": true,
    "workspaceSymbolProvider": true,
    "inlayHintProvider": { "resolveProvider": true },
    "declarationProvider": true,
    "typeDefinitionProvider": true,
    "implementationProvider": true,
    "documentFormattingProvider": true,
    "documentRangeFormattingProvider": true,
    "documentOnTypeFormattingProvider": {
      "firstTriggerCharacter": "}",
      "moreTriggerCharacters": [";", ":"]
    },
    "selectionRangeProvider": true,
    "documentLinkProvider": { "resolveProvider": true },
    "linkedEditingRangeProvider": true,
    "monikerProvider": true,
    "documentColorProvider": true,
    "callHierarchyProvider": true,
    "typeHierarchyProvider": true,
    "codeActionProvider": { "resolveProvider": true },
    "codeLensProvider": { "resolveProvider": true },
    "executeCommandProvider": {
      "commands": ["shadow.showReferences", "shadow.formatDocument", "shadow.applyEdit"]
    },
    "diagnosticProvider": {
      "interFileDependencies": true,
      "workspaceDiagnostics": true
    },
    "inlineValueProvider": true,
    "inlineCompletionProvider": true,
    "window": { "showDocument": { "support": true } },
    "workspace": {
      "workspaceFolders": { "supported": true, "changeNotifications": true },
      "fileOperations": {
        "willCreate": true, "didCreate": true,
        "willRename": true, "didRename": true,
        "willDelete": true, "didDelete": true
      }
    }
  }
}
```

**初始化副作用**:
- 提取 workspaceFolders / rootUri 存入 `lsp_workspace_folders`
- 对每个工作区文件夹启动原生文件系统监听（`shadow_fs_watch_start`）
- 启用 GC（`lsp_rt_gc_enable`）+ 保守式数据段扫描注册（`lsp_rt_gc_init_conservative`）
- 初始化互斥锁（`lsp_init_mutexes`）

---

### 1.2 initialized

**方法**: `initialized`（通知）

**说明**: 客户端确认初始化完成。服务端无需响应。

**实现**: 空操作（返回空字符串）。

---

### 1.3 shutdown

**方法**: `shutdown`（请求）

**说明**: 客户端请求服务器关闭。服务端应清理资源但保持进程存活，等待 `exit` 通知。

**响应**: `null`

---

### 1.4 exit

**方法**: `exit`（通知）

**说明**: 客户端通知服务器退出。服务端设置 `lsp_exit_flag = 1`，主循环退出，进程结束。

**实现**: 设置退出标志，主循环检测后退出。

---

### 1.5 textDocument/didOpen

**方法**: `textDocument/didOpen`（通知）

**说明**: 文档打开通知。服务端存储文档内容和版本号，触发首次编译和诊断推送。

**参数**:
```jsonc
{
  "textDocument": {
    "uri": "file:///C:/proj/main.shadow",
    "languageId": "shadow",
    "version": 1,
    "text": "fn main() -> int { return 0; }"
  }
}
```

**处理流程**:
1. `lsp_doc_put_v(uri, text, version)` — 存储文档内容和版本号
2. `lsp_compile_cached(uri, text)` — 编译（首次必未命中缓存）
3. `lsp_publish_diagnostics(uri)` — 推送诊断
4. `lsp_publish_import_diagnostics(r, uri)` — 推送 import 链诊断
5. `lsp_track_imports(r, uri)` — 记录 import 文件监听

**副作用**: 通过 stdout 推送 `textDocument/publishDiagnostics` 通知。

---

### 1.6 textDocument/didChange

**方法**: `textDocument/didChange`（通知）

**说明**: 文档变更通知。支持增量同步（TextDocumentSync=2），服务端应用 range 补丁更新文档镜像。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow", "version": 2 },
  "contentChanges": [
    {
      "range": { "start": {"line":0,"character":0}, "end": {"line":0,"character":5} },
      "text": "fn add"
    }
  ]
}
```

**处理流程**:
1. 遍历 `contentChanges`，对每个变更应用 splice 补丁到文档镜像
2. `lsp_doc_put_v(uri, updated_text, version)` — 更新文档和版本号
3. `lsp_compile_cached(uri, updated_text)` — 增量编译（缓存命中则跳过）
4. `lsp_publish_diagnostics(uri)` — 推送诊断
5. `lsp_track_imports(r, uri)` — 更新 import 文件监听
6. `lsp_maybe_gc()` — GC 节流

---

### 1.7 textDocument/didClose

**方法**: `textDocument/didClose`（通知）

**说明**: 文档关闭通知。服务端推送空诊断清除标记。

**处理流程**:
1. 推送空诊断: `{"diagnostics":[]}` 清除编辑器中的错误标记
2. 从文档存储中移除 URI（`lsp_doc_remove`）
3. 清理文件监听条目（`lsp_remove_watched_for_doc`）

---

### 1.8 textDocument/didSave

**方法**: `textDocument/didSave`（通知）

**说明**: 文档保存通知。服务端重新编译并推送诊断，确保保存后的状态一致。

**处理流程**:
1. `lsp_publish_diagnostics(uri)` — 重新编译并推送诊断

---

### 1.9 textDocument/willSave

**方法**: `textDocument/willSave`（通知）

**说明**: 文档保存前通知。服务端当前为空操作（保留接口供未来扩展，如保存时自动格式化）。

---

### 1.10 textDocument/willSaveWaitUntil

**方法**: `textDocument/willSaveWaitUntil`（请求）

**说明**: 文档保存前等待服务端返回编辑操作。当前实现返回格式化的 TextEdit[]（等同于保存时自动格式化）。

**响应**: `TextEdit[]` — 格式化编辑列表

---

## 2. 跳转导航

### 2.1 textDocument/definition

**方法**: `textDocument/definition`（请求）

**说明**: 跳转到光标处符号的定义位置。支持函数、变量、结构体字段、枚举变体。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" },
  "position": { "line": 10, "character": 5 }
}
```

**响应**: `Location | Location[] | null`

**实现**:
1. `lsp_compile_cached` 获取编译结果
2. `api_find_definition(r, line, col)` — 查找定义位置
   - 遍历函数列表匹配函数名
   - 遍历结构体字段匹配字段名
   - 遍历枚举变体匹配变体名
3. 返回 `Location`（含 uri + range）

---

### 2.2 textDocument/declaration

**方法**: `textDocument/declaration`（请求）

**说明**: 跳转到符号的声明位置。区别于 definition：若符号来自 import，跳转到 import 声明语句位置。

**实现**:
1. 检查 `Program.imports`，若光标处符号来自 import → 返回 import 语句的 Location
2. 否则委托 `definition` 逻辑

---

### 2.3 textDocument/typeDefinition

**方法**: `textDocument/typeDefinition`（请求）

**说明**: 跳转到光标处变量的类型定义。

**实现**:
1. `api_type_at_pos(r, line, col)` — 获取变量类型名
2. 在 `Program.structs` / `Program.enums` 中查找类型定义的 loc
3. 返回 `Location`

---

### 2.4 textDocument/implementation

**方法**: `textDocument/implementation`（请求）

**说明**: 跳转到 trait 的实现块。

**实现**:
1. 获取光标处类型名
2. 遍历 `Program.trait_impls`，匹配 `type_name` 后返回 impl 块的 Location

---

### 2.5 textDocument/references

**方法**: `textDocument/references`（请求）

**说明**: 查找符号的所有引用位置。支持跨文件搜索。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" },
  "position": { "line": 5, "character": 3 },
  "context": { "includeDeclaration": true }
}
```

**响应**: `Location[]`

**实现**:
1. 在当前文档中搜索引用
2. 扫描所有已打开文档（`lsp_doc_uris`）
3. 递归编译 import 链，搜索 import 文件中的引用
4. 扫描工作区所有 `.shadow` 文件（`lsp_scan_dir_for_shadow`，最大深度 3）

---

## 3. 智能提示

### 3.1 textDocument/hover

**方法**: `textDocument/hover`（请求）

**说明**: 悬停提示，返回 Markdown 格式的内容。

**响应**:
```jsonc
{
  "contents": {
    "kind": "markdown",
    "value": "```shadow\nfn add(a: int, b: int) -> int\n```\n\n---\n// 计算两个整数的和"
  },
  "range": { "start": {"line":10,"character":4}, "end": {"line":10,"character":7} }
}
```

**实现**: `api_hover_info(r, line, col)` 根据光标处节点类型区分：
- **函数调用** → 函数签名 + 文档注释
- **变量** → `let varname: type` 格式
- **结构体** → 多行格式（字段分行显示）
- **枚举** → 多行格式（变体分行显示）
- **类型名** → 类型定义

---

### 3.2 textDocument/completion

**方法**: `textDocument/completion`（请求）

**说明**: 代码补全。支持前缀过滤、成员补全、作用域感知、跨文件补全、结构体字面量补全。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" },
  "position": { "line": 10, "character": 5 },
  "context": { "triggerCharacter": ".", "triggerKind": 2 }
}
```

**响应**: `CompletionList`
```jsonc
{
  "isIncomplete": false,
  "items": [
    {
      "label": "add",
      "kind": 3,
      "detail": "fn add(a: int, b: int) -> int",
      "insertText": "add(${1:a}, ${2:b})",
      "insertTextFormat": 2,
      "sortText": "1"
    }
  ]
}
```

**补全上下文检测**:
1. **成员补全**：光标前为 `expr.` → 解析 expr 类型，列出结构体字段
2. **结构体字面量**：光标在 `StructName {` 之后 → 列出字段补全
3. **前缀过滤**：提取光标前缀，`starts_with` 过滤
4. **跨文件**：递归编译 import 链，合并 import 文件符号

**sortText 排序**:
| 前缀 | 符号类型 | 优先级 |
|------|----------|--------|
| `"0"` | 局部变量 / 参数 | 最高 |
| `"1"` | 函数 / 全局变量 | 高 |
| `"2"` | 结构体 / 枚举 | 中 |
| `"3"` | 关键字 | 低 |
| `"4"` | 类型名 | 最低 |

**补全项 kind 值**: 1=Text, 3=Function, 5=Field, 6=Variable, 7=Class, 10=Enum, 13=Keyword, 14=Snippet, 21=Struct, 22=TypeParameter

---

### 3.3 completionItem/resolve

**方法**: `completionItem/resolve`（请求）

**说明**: 延迟加载补全项的详细信息（签名 detail + 文档注释 documentation）。

**请求参数**: 完整的 `CompletionItem`（至少含 label）

**响应**: 补充了 `detail` 和 `documentation` 字段的 `CompletionItem`

**实现**: 根据 label 查找函数定义，填充签名 detail 和 `//` 文档注释 documentation。

---

### 3.4 textDocument/signatureHelp

**方法**: `textDocument/signatureHelp`（请求）

**说明**: 函数参数签名帮助，高亮当前正在输入的参数。

**触发字符**: `(` 和 `,`

**响应**:
```jsonc
{
  "signatures": [
    {
      "label": "fn add(a: int, b: int) -> int",
      "documentation": "// 计算两个整数的和",
      "parameters": [
        { "label": "a: int" },
        { "label": "b: int" }
      ]
    }
  ],
  "activeSignature": 0,
  "activeParameter": 1
}
```

**实现**:
1. 获取光标处函数名
2. 从函数定义提取签名和参数
3. 从光标位置向左扫描到 `(`，统计逗号数量确定 `activeParameter`
4. 从函数定义前提取 `//` 文档注释作为 documentation

---

### 3.5 textDocument/inlayHint

**方法**: `textDocument/inlayHint`（请求）

**说明**: 内联提示，在代码中显示变量类型推断结果。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" },
  "range": { "start": {"line":0,"character":0}, "end": {"line":50,"character":0} }
}
```

**响应**: `InlayHint[]`
```jsonc
[
  {
    "position": {"line": 5, "character": 8},
    "label": ": int",
    "kind": 1,
    "paddingLeft": true
  }
]
```

---

### 3.6 inlayHint/resolve

**方法**: `inlayHint/resolve`（请求）

**说明**: 延迟加载 inlayHint 的详细信息（类型 tooltip）。

**响应**: 添加了 `tooltip` 字段的 `InlayHint`

---

### 3.7 textDocument/inlineCompletion

**方法**: `textDocument/inlineCompletion`（请求）

**说明**: 内联补全（灰色预览风格）。提取光标处前缀，匹配已声明函数名，生成函数调用骨架。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" },
  "position": { "line": 10, "character": 5 },
  "context": { "triggerKind": 0 }
}
```

**响应**: `InlineCompletionList`
```jsonc
{
  "items": [
    {
      "insertText": "add(${1:a}, ${2:b})",
      "filterText": "add",
      "range": { "start": {"line":10,"character":3}, "end": {"line":10,"character":5} }
    }
  ]
}
```

**实现**: 提取光标前缀，匹配 `starts_with` 且非完全匹配的函数名，生成函数调用骨架。

---

## 4. 诊断

### 4.1 textDocument/publishDiagnostics（推送式）

**方法**: `textDocument/publishDiagnostics`（通知，服务端→客户端）

**说明**: 推送式诊断。在 didOpen / didChange / didSave 后自动推送。

**通知结构**:
```jsonc
{
  "jsonrpc": "2.0",
  "method": "textDocument/publishDiagnostics",
  "params": {
    "uri": "file:///C:/proj/main.shadow",
    "version": 2,
    "diagnostics": [
      {
        "range": { "start": {"line":5,"character":3}, "end": {"line":5,"character":7} },
        "severity": 1,
        "message": "return without value"
      }
    ]
  }
}
```

**severity 值**: 1=Error, 2=Warning, 3=Information, 4=Hint

**实现**: `lsp_publish_diagnostics(uri)` 从 CompileResult 提取 `api_sdiag_json_array`（已是 0-based LSP Diagnostic[] 格式），附带文档版本号。

**import 链诊断**: `lsp_publish_import_diagnostics(r, uri)` 遍历 import 文件，独立编译并为每个 import 文件推送 publishDiagnostics。

---

### 4.2 textDocument/diagnostic（拉取式）

**方法**: `textDocument/diagnostic`（请求，LSP 3.17 pull model）

**说明**: 拉取式诊断。客户端主动请求当前文档的诊断。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" }
}
```

**响应**: `FullDocumentDiagnosticReport`
```jsonc
{
  "kind": "full",
  "resultId": "844-1568",
  "items": [
    {
      "range": { "start": {"line":5,"character":3}, "end": {"line":5,"character":7} },
      "severity": 1,
      "message": "return without value"
    }
  ]
}
```

**实现**: 合并当前文档诊断 + import 链诊断到响应中。`resultId` 由 token 数 + 源码长度构成，客户端可用于 delta 请求。

**capability**: `diagnosticProvider: { interFileDependencies: true, workspaceDiagnostics: true }`

---

### 4.3 workspace/diagnostic

**方法**: `workspace/diagnostic`（请求）

**说明**: 工作区级拉取诊断。返回所有已打开文档 + 工作区 `.shadow` 文件的诊断。

**响应**: `WorkspaceDiagnosticReport`
```jsonc
{
  "items": [
    {
      "uri": "file:///C:/proj/main.shadow",
      "version": 2,
      "kind": "full",
      "items": [ /* 诊断数组 */ ]
    },
    {
      "uri": "file:///C:/proj/utils.shadow",
      "version": null,
      "kind": "full",
      "items": [ /* 诊断数组 */ ]
    }
  ]
}
```

**实现**: `lsp_handle_workspace_diagnostic` 遍历所有已打开文档（使用 LRU 缓存的编译结果）+ 工作区 `.shadow` 文件（递归深度 3，独立编译），为每个文件生成诊断条目。已打开文档附带 version，工作区文件 version 为 null。

---

## 5. 重构

### 5.1 textDocument/rename

**方法**: `textDocument/rename`（请求）

**说明**: 跨文件符号重命名。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" },
  "position": { "line": 5, "character": 3 },
  "newName": "new_name"
}
```

**响应**: `WorkspaceEdit`
```jsonc
{
  "changes": {
    "file:///C:/proj/main.shadow": [
      { "range": {...}, "newText": "new_name" }
    ],
    "file:///C:/proj/utils.shadow": [
      { "range": {...}, "newText": "new_name" }
    ]
  }
}
```

**实现**: 扫描工作区所有 `.shadow` 文件（非仅已打开文档），对每个文件编译后搜索引用，生成 TextEdit。`lsp_scan_dir_for_shadow` 递归扫描目录（最大深度 3）。

---

### 5.2 textDocument/prepareRename

**方法**: `textDocument/prepareRename`（请求）

**说明**: 重命名前验证光标位置是否可重命名。

**响应**: `{ range, placeholder } | null`

**实现**:
1. 提取光标处标识符
2. 检查是否为关键字（关键字返回 null，不可重命名）
3. 返回标识符的 Range 和当前名称作为 placeholder

---

### 5.3 textDocument/codeAction

**方法**: `textDocument/codeAction`（请求）

**说明**: 代码操作（快速修复）。扫描诊断中的错误，提供自动修复建议。

**响应**: `CodeAction[]`

**支持的修复模式**:
| 诊断模式 | 修复操作 |
|----------|----------|
| return without value | 插入 `return 0;` |
| undefined variable | 插入 `let varname = 0;` 声明 |
| 缺 `)` | 在诊断位置插入 `)` |
| 缺 `}` | 在诊断位置插入 `}` |
| 类型不匹配 | 插入 `as` 类型转换 |

---

### 5.4 codeAction/resolve

**方法**: `codeAction/resolve`（请求）

**说明**: 延迟加载 codeAction 的详情（文档注释 tooltip）。

**实现**: 保留原始 edit，根据 action title 添加文档注释。

---

### 5.5 textDocument/codeLens

**方法**: `textDocument/codeLens`（请求）

**说明**: 代码透镜。对每个函数定义计算引用数。

**响应**: `CodeLens[]`
```jsonc
[
  {
    "range": { "start": {"line":3,"character":0}, "end": {"line":3,"character":20} },
    "command": {
      "title": "references: 5",
      "command": "shadow.showReferences"
    }
  }
]
```

---

### 5.6 codeLens/resolve

**方法**: `codeLens/resolve`（请求）

**说明**: 延迟加载 codeLens 的 tooltip。

**响应**: 添加了 `tooltip` 字段的 `CodeLens`

---

### 5.7 textDocument/formatting

**方法**: `textDocument/formatting`（请求）

**说明**: 全文格式化。

**参数**:
```jsonc
{
  "textDocument": { "uri": "file:///C:/proj/main.shadow" },
  "options": { "tabSize": 4, "insertSpaces": true }
}
```

**响应**: `TextEdit[]`

**格式化规则**:
1. Tab → 空格转换（tabSize 配置）
2. 基于大括号深度的缩进修正
3. 运算符两侧空格规整
4. 行尾 trim

---

### 5.8 textDocument/rangeFormatting

**方法**: `textDocument/rangeFormatting`（请求）

**说明**: 按范围格式化。

**参数**:
```jsonc
{
  "textDocument": { "uri": "..." },
  "range": { "start": {"line":5,"character":0}, "end": {"line":10,"character":0} },
  "options": { "tabSize": 4, "insertSpaces": true }
}
```

**实现**: 仅格式化指定行范围。

---

### 5.9 textDocument/onTypeFormatting

**方法**: `textDocument/onTypeFormatting`（请求）

**说明**: 输入时格式化。

**触发字符**: `}`（首字符）、`;`、`:`（附加字符）

**参数**:
```jsonc
{
  "textDocument": { "uri": "..." },
  "position": { "line": 10, "character": 5 },
  "ch": "}",
  "options": { "tabSize": 4, "insertSpaces": true }
}
```

**实现**:
- `ch="}"`: 重缩进当前行 + 下一行
- `ch="\n"`: 检查上一行是否以 `{` 结尾，修正缩进

---

## 6. 导航与符号

### 6.1 textDocument/documentSymbol

**方法**: `textDocument/documentSymbol`（请求）

**说明**: 当前文件的符号大纲。

**响应**: `DocumentSymbol[]`（层级结构）
```jsonc
[
  {
    "name": "main",
    "kind": 12,
    "range": {...},
    "selectionRange": {...},
    "children": []
  },
  {
    "name": "Point",
    "kind": 23,
    "range": {...},
    "selectionRange": {...},
    "children": [
      { "name": "x", "kind": 8, "range": {...}, "selectionRange": {...} },
      { "name": "y", "kind": 8, "range": {...}, "selectionRange": {...} }
    ]
  }
]
```

**SymbolKind 值**: 8=Field, 10=Enum, 12=Function, 23=Struct, 25=Variable

---

### 6.2 workspace/symbol

**方法**: `workspace/symbol`（请求）

**说明**: 跨文件符号搜索。

**参数**:
```jsonc
{ "query": "Point" }
```

**响应**: `SymbolInformation[]`
```jsonc
[
  {
    "name": "Point",
    "kind": 23,
    "location": { "uri": "file:///C:/proj/main.shadow", "range": {...} },
    "containerName": "main.shadow"
  }
]
```

**实现**:
1. 扫描所有已打开文档（`lsp_doc_is_open`）编译收集符号
2. 递归扫描工作区 `.shadow` 文件（`lsp_scan_workspace_files`，最大深度 3）
3. 包含函数（kind=12）、结构体（kind=23）、枚举（kind=10）符号
4. 空查询返回所有符号

---

### 6.3 workspaceSymbol/resolve

**方法**: `workspaceSymbol/resolve`（请求）

**说明**: 延迟加载工作区符号的详情（添加 containerName）。

**实现**: 从文件路径提取 containerName（文件名）。

---

### 6.4 textDocument/foldingRange

**方法**: `textDocument/foldingRange`（请求）

**说明**: 基于语法结构的代码折叠范围。

**响应**: `FoldingRange[]`
```jsonc
[
  { "startLine": 3, "endLine": 10, "kind": "region" }
]
```

**实现**: 基于大括号 `{`/`}` 匹配和函数体范围生成折叠区域。

---

### 6.5 textDocument/documentHighlight

**方法**: `textDocument/documentHighlight`（请求）

**说明**: 高亮当前文档中同一符号的所有出现。

**响应**: `DocumentHighlight[]`
```jsonc
[
  { "range": {...}, "kind": 1 }
]
```

**kind 值**: 1=Text, 2=Read, 3=Write

---

### 6.6 textDocument/selectionRange

**方法**: `textDocument/selectionRange`（请求）

**说明**: 语义化选区扩展，逐层扩大选区范围。

**参数**:
```jsonc
{
  "textDocument": { "uri": "..." },
  "positions": [{ "line": 10, "character": 5 }]
}
```

**响应**: `SelectionRange`（递归 parent 链）
```jsonc
{
  "range": {...},
  "parent": {
    "range": {...},
    "parent": { "range": {...} }
  }
}
```

**实现**: 构建递归 parent 链（标识符 → 表达式 → 语句 → 函数体 → 文件）。

---

### 6.7 textDocument/documentLink

**方法**: `textDocument/documentLink`（请求）

**说明**: 代码中的可点击链接（import 路径）。

**响应**: `DocumentLink[]`
```jsonc
[
  {
    "range": {...},
    "target": "file:///C:/proj/utils.shadow"
  }
]
```

**实现**: 使用 `lsp_resolve_import_path` 精确解析 import 路径。

---

### 6.8 documentLink/resolve

**方法**: `documentLink/resolve`（请求）

**说明**: 延迟加载文档链接的 target。

**实现**: 返回已解析的 target URI。

---

## 7. 类型层次

### 7.1 textDocument/prepareTypeHierarchy

**方法**: `textDocument/prepareTypeHierarchy`（请求）

**说明**: 准备类型层次。光标处为结构体/枚举时返回 TypeHierarchyItem。

**响应**: `TypeHierarchyItem[]`
```jsonc
[
  {
    "name": "Point",
    "kind": 23,
    "uri": "file:///C:/proj/main.shadow",
    "range": {...},
    "selectionRange": {...},
    "data": 0
  }
]
```

**实现**: 查找光标处结构体/枚举，返回 TypeHierarchyItem，`data` 为类型在符号表中的索引。

---

### 7.2 typeHierarchy/supertypes

**方法**: `typeHierarchy/supertypes`（请求）

**说明**: 查找类型的父 trait。

**参数**: `{ "item": TypeHierarchyItem }`

**响应**: `TypeHierarchyItem[]`

**实现**: 遍历 `Program.trait_impls`，匹配 `type_name` 后返回对应的 trait TypeHierarchyItem。

---

### 7.3 typeHierarchy/subtypes

**方法**: `typeHierarchy/subtypes`（请求）

**说明**: 查找 trait 的实现类型。

**参数**: `{ "item": TypeHierarchyItem }`

**响应**: `TypeHierarchyItem[]`

**实现**: 遍历 `Program.trait_impls`，匹配 `trait_name` 后返回对应的类型 TypeHierarchyItem。

---

## 8. 调用层次

### 8.1 textDocument/prepareCallHierarchy

**方法**: `textDocument/prepareCallHierarchy`（请求）

**说明**: 准备调用层次。光标处为函数时返回 CallHierarchyItem。

**响应**: `CallHierarchyItem[]`
```jsonc
[
  {
    "name": "add",
    "kind": 12,
    "uri": "file:///C:/proj/main.shadow",
    "range": {...},
    "selectionRange": {...},
    "data": 3
  }
]
```

---

### 8.2 callHierarchy/incomingCalls

**方法**: `callHierarchy/incomingCalls`（请求）

**说明**: 查找"谁调用了我"。

**参数**: `{ "item": CallHierarchyItem }`

**响应**: `CallHierarchyIncomingCall[]`
```jsonc
[
  {
    "from": { "name": "main", "kind": 12, "uri": "...", "range": {...}, "selectionRange": {...} },
    "fromRanges": [{...}]
  }
]
```

**实现**: 搜索 import 链中的文件，查找调用目标函数的代码位置。

---

### 8.3 callHierarchy/outgoingCalls

**方法**: `callHierarchy/outgoingCalls`（请求）

**说明**: 查找"我调用了谁"。

**参数**: `{ "item": CallHierarchyItem }`

**响应**: `CallHierarchyOutgoingCall[]`
```jsonc
[
  {
    "to": { "name": "add", "kind": 12, "uri": "...", "range": {...}, "selectionRange": {...} },
    "fromRanges": [{...}]
  }
]
```

**实现**: 分析函数体内的函数调用，返回被调用函数的 CallHierarchyItem。

---

## 9. 语义 Token

### 9.1 textDocument/semanticTokens/full

**方法**: `textDocument/semanticTokens/full`（请求）

**说明**: 完整语义 Token 数据。

**响应**: `SemanticTokens`
```jsonc
{
  "data": [5, 0, 3, 2, 0, 0, 4, 2, 0, 0, ...]
}
```

**data 编码**: 每个 Token 为 5 个整数 `[deltaLine, deltaStart, length, tokenType, tokenModifiers]`

**Token 类型**:
| 索引 | 类型 |
|------|------|
| 0 | keyword |
| 1 | variable |
| 2 | function |
| 3 | struct |
| 4 | enum |
| 5 | string |
| 6 | number |
| 7 | type |
| 8 | comment |

**legend**: `{ "tokenTypes": ["keyword","variable","function","struct","enum","string","number","type","comment"], "tokenModifiers": [] }`

---

### 9.2 textDocument/semanticTokens/full/delta

**方法**: `textDocument/semanticTokens/full/delta`（请求）

**说明**: 增量语义 Token。基于 `resultId` 判断是否变化。

**参数**:
```jsonc
{
  "textDocument": { "uri": "..." },
  "previousResultId": "844-1568"
}
```

**响应（无变化）**: `SemanticTokensDelta`
```jsonc
{ "edits": [] }
```

**响应（有变化）**: 返回完整 data
```jsonc
{ "resultId": "845-1572", "data": [...] }
```

**实现**:
1. 计算 resultId = tokenCount + "-" + srcLength
2. 若 prev_rid 匹配 → 返回空 edits
3. 若不匹配 → 解析上一次 token data，计算 diff 生成最小 edits

---

### 9.3 textDocument/semanticTokens/range

**方法**: `textDocument/semanticTokens/range`（请求）

**说明**: 按范围请求语义 Token。

**参数**:
```jsonc
{
  "textDocument": { "uri": "..." },
  "range": { "start": {"line":5,"character":0}, "end": {"line":10,"character":0} }
}
```

**实现**: 在 `/full` 基础上按 start/end 行过滤。

---

## 10. 颜色

### 10.1 textDocument/documentColor

**方法**: `textDocument/documentColor`（请求）

**说明**: 扫描源码中的颜色字面量。

**响应**: `DocumentColor[]`
```jsonc
[
  {
    "range": {...},
    "color": { "red": 1.0, "green": 0.0, "blue": 0.0, "alpha": 1.0 }
  }
]
```

**支持的格式**:
- `#RGB` — 3 位十六进制
- `#RRGGBB` — 6 位十六进制
- `#RRGGBBAA` — 8 位十六进制（含 alpha 通道）

---

### 10.2 textDocument/colorPresentation

**方法**: `textDocument/colorPresentation`（请求）

**说明**: 给定 RGBA 值，返回可显示的颜色格式字符串。

**参数**:
```jsonc
{
  "textDocument": { "uri": "..." },
  "color": { "red": 1.0, "green": 0.0, "blue": 0.0, "alpha": 1.0 },
  "range": {...}
}
```

**响应**: `ColorPresentation[]`
```jsonc
[
  { "label": "#FF0000" },
  { "label": "rgb(255, 0, 0)" }
]
```

**实现**:
- hex 格式：`#RRGGBB`（无 alpha）或 `#RRGGBBAA`（有 alpha，9 字符）
- rgb 格式：`rgb(r, g, b)` 或 `rgba(r, g, b, a)`

---

## 11. 文件操作

### 11.1 workspace/willCreateFiles

**方法**: `workspace/willCreateFiles`（请求）

**说明**: 文件创建前请求。服务端返回 null（允许创建，不附加编辑）。

**响应**: `null`

---

### 11.2 workspace/didCreateFiles

**方法**: `workspace/didCreateFiles`（通知）

**说明**: 文件创建后通知。服务端当前为空操作。

---

### 11.3 workspace/willRenameFiles

**方法**: `workspace/willRenameFiles`（请求）

**说明**: 文件重命名前请求。服务端返回 null（允许重命名）。

**响应**: `null`

---

### 11.4 workspace/didRenameFiles

**方法**: `workspace/didRenameFiles`（通知）

**说明**: 文件重命名后通知。

**处理流程**:
1. `lsp_doc_rename(old_uri, new_uri)` — 迁移文档存储（旧 URI → 新 URI）
2. 失效旧 URI 的缓存
3. 迁移版本号
4. 更新文件监听条目

---

### 11.5 workspace/willDeleteFiles

**方法**: `workspace/willDeleteFiles`（请求）

**说明**: 文件删除前请求。服务端返回 null（允许删除）。

**响应**: `null`

---

### 11.6 workspace/didDeleteFiles

**方法**: `workspace/didDeleteFiles`（通知）

**说明**: 文件删除后通知。

**处理流程**:
1. `lsp_doc_remove(uri)` — 从文档存储中移除对应 URI
2. 失效对应缓存
3. 清理文件监听条目（`lsp_remove_watched_for_doc`）

---

## 12. 联动编辑与标识符

### 12.1 textDocument/linkedEditingRange

**方法**: `textDocument/linkedEditingRange`（请求）

**说明**: 联动编辑范围。编辑任一 range 时，其他 range 联动修改。

**响应**:
```jsonc
{
  "ranges": [
    { "start": {"line":3,"character":4}, "end": {"line":3,"character":8} },
    { "start": {"line":7,"character":4}, "end": {"line":7,"character":8} }
  ],
  "wordPattern": "[a-zA-Z_][a-zA-Z0-9_]*"
}
```

**实现**: `lsp_find_word_ranges(src, word)` 直接扫描源码，匹配所有同名标识符的精确 Range。

---

### 12.2 textDocument/moniker

**方法**: `textDocument/moniker`（请求）

**说明**: 跨项目符号唯一标识。

**响应**: `Moniker[]`
```jsonc
[
  {
    "scheme": "shadow",
    "identifier": "main/add"
  }
]
```

**实现**: 使用 `{module_name}/{symbol_name}` 作为唯一标识。

---

### 12.3 textDocument/inlineValue

**方法**: `textDocument/inlineValue`（请求）

**说明**: 调试时的内联值显示。

**响应**: `InlineValue[]`
```jsonc
[
  {
    "range": {...},
    "text": "x = 42"
  }
]
```

**实现**: 遍历函数体 `STMT_LET` 节点，为每个变量生成 `InlineValueText`（含 range + text）。

---

## 13. 工作区

### 13.1 workspace/didChangeWatchedFiles

**方法**: `workspace/didChangeWatchedFiles`（通知）

**说明**: 文件变更通知（来自客户端的文件监听器）。

**参数**:
```jsonc
{
  "changes": [
    { "uri": "file:///C:/proj/utils.shadow", "type": 2 }
  ]
}
```

**type 值**: 1=Created, 2=Changed, 3=Deleted

**处理流程**:
1. 对每个变更文件：
   - 失效受影响 URI 及其依赖文档的缓存
2. `lsp_send_refresh_on_change()` — 发送 4 个 refresh 通知

---

### 13.2 workspace/configuration

**方法**: `workspace/configuration`（请求，服务端→客户端）

**说明**: 服务端向客户端拉取配置。

**请求参数**:
```jsonc
{
  "items": [
    { "section": "shadow.formatting" },
    { "section": "shadow.diagnostics" },
    { "section": "shadow.completion" }
  ]
}
```

**响应**: 返回各 section 的配置对象

**实现**: 存储客户端下发的配置项，formatting/diagnostics/completion 等功能可读取。

---

### 13.3 workspace/didChangeConfiguration

**方法**: `workspace/didChangeConfiguration`（通知）

**说明**: 配置变更通知。

**处理流程**: 解析 `settings` 中的 `shadow.formatting`、`shadow.diagnostics`、`shadow.completion` 配置段，更新内部配置状态。

---

### 13.4 workspace/didChangeWorkspaceFolders

**方法**: `workspace/didChangeWorkspaceFolders`（通知）

**说明**: 工作区文件夹变更通知。

**参数**:
```jsonc
{
  "event": {
    "added": [{ "uri": "file:///C:/proj2", "name": "proj2" }],
    "removed": [{ "uri": "file:///C:/proj1", "name": "proj1" }]
  }
}
```

**处理流程**: 更新 `lsp_workspace_folders`，为新文件夹启动文件监听，为移除的文件夹停止监听。

---

### 13.5 workspace/executeCommand

**方法**: `workspace/executeCommand`（请求）

**说明**: 执行自定义命令。

**支持的命令**:
| 命令 | 说明 |
|------|------|
| `shadow.showReferences` | 显示引用（codeLens 点击触发） |
| `shadow.formatDocument` | 格式化文档 |
| `shadow.applyEdit` | 应用编辑（服务端→客户端 applyEdit 桥接） |

---

### 13.6 workspace/applyEdit

**方法**: `workspace/applyEdit`（请求，服务端→客户端）

**说明**: 服务端请求客户端应用编辑操作（如批量重构）。

**请求参数**:
```jsonc
{
  "label": "shadow-rename",
  "edit": {
    "changes": {
      "file:///C:/proj/main.shadow": [
        { "range": {...}, "newText": "new_name" }
      ]
    }
  }
}
```

**响应**: `{ "applied": true }`

**实现**: 通过 `shadow.applyEdit` 命令触发，服务端发送 applyEdit 请求并读取客户端响应。

---

## 14. 窗口

### 14.1 window/showMessage

**方法**: `window/showMessage`（通知，服务端→客户端）

**说明**: 在编辑器中显示消息。

**通知结构**:
```jsonc
{
  "jsonrpc": "2.0",
  "method": "window/showMessage",
  "params": { "type": 3, "message": "Shadow LSP: info message" }
}
```

**type 值**: 1=Error, 2=Warning, 3=Info, 4=Log

---

### 14.2 window/showMessageRequest

**方法**: `window/showMessageRequest`（请求，服务端→客户端）

**说明**: 显示带按钮的消息，等待用户选择。

**请求参数**:
```jsonc
{
  "type": 1,
  "message": "Shadow LSP: choose an action",
  "actions": [
    { "title": "Yes" },
    { "title": "No" }
  ]
}
```

**响应**: 用户选择的 `MessageActionItem` 或 null

---

### 14.3 window/logMessage

**方法**: `window/logMessage`（通知，服务端→客户端）

**说明**: 输出日志消息到输出面板。

---

### 14.4 window/showDocument

**方法**: `window/showDocument`（请求，服务端→客户端）

**说明**: 服务端请求客户端打开或聚焦文件。

**请求参数**:
```jsonc
{
  "uri": "file:///C:/proj/main.shadow",
  "takeFocus": true,
  "selection": { "start": {"line":5,"character":0}, "end": {"line":5,"character":10} }
}
```

**响应**: `{ "success": true }`

**capability**: `window.showDocument.support = true`

---

### 14.5 telemetry/event

**方法**: `telemetry/event`（通知，服务端→客户端）

**说明**: 发送遥测事件数据。

**通知结构**:
```jsonc
{
  "jsonrpc": "2.0",
  "method": "telemetry/event",
  "params": { "event": "test", "counter": 3 }
}
```

---

## 15. 进度报告

### 15.1 $/progress

**方法**: `$/progress`（通知，服务端→客户端）

**说明**: 进度报告通知。通过 token 关联进度会话。

**通知结构（开始）**:
```jsonc
{
  "jsonrpc": "2.0",
  "method": "$/progress",
  "params": {
    "token": "progress-1",
    "value": { "kind": "begin", "title": "Working", "cancellable": false }
  }
}
```

**通知结构（报告）**:
```jsonc
{
  "params": {
    "token": "progress-1",
    "value": { "kind": "report", "percentage": 50, "message": "Halfway" }
  }
}
```

**通知结构（结束）**:
```jsonc
{
  "params": {
    "token": "progress-1",
    "value": { "kind": "end", "message": "Done" }
  }
}
```

---

### 15.2 window/workDoneProgress/create

**方法**: `window/workDoneProgress/create`（请求，服务端→客户端）

**说明**: 服务端请求客户端创建进度 token。

**请求参数**: `{ "token": "progress-1" }`

**响应**: `null`（创建成功）

**流程**: `lsp_progress_create(cancellable)` → 客户端创建 token → `$/progress` begin → report → end

---

### 15.3 window/workDoneProgress/cancel

**方法**: `window/workDoneProgress/cancel`（通知，客户端→服务端）

**说明**: 客户端取消进度。

**处理流程**: `lsp_handle_progress_cancel(body)` 将 token 标记为已取消。

---

## 16. 协议控制

### 16.1 $/cancelRequest

**方法**: `$/cancelRequest`（通知）

**说明**: 取消正在处理的请求。

**参数**:
```jsonc
{ "id": 5 }
```

**实现**: `lsp_handle_cancel_request(body)` 将请求 ID 加入取消列表 `lsp_cancelled_ids`。

---

### 16.2 $/setTrace

**方法**: `$/setTrace`（通知）

**说明**: 设置 trace 级别。

**参数**:
```jsonc
{ "value": "verbose" }
```

**值**: `"off"` | `"messages"` | `"verbose"`

**实现**: `lsp_handle_set_trace(body)` 更新 `lsp_trace_level`。

---

### 16.3 $/logTrace

**方法**: `$/logTrace`（通知，服务端→客户端）

**说明**: 输出 trace 日志。仅在 trace 级别为 verbose 时发送。

**通知结构**:
```jsonc
{
  "jsonrpc": "2.0",
  "method": "$/logTrace",
  "params": { "message": "Shadow LSP: trace test message" }
}
```

---

### 16.4 Refresh 通知（4 个）

| 方法 | 方向 | 说明 |
|------|------|------|
| `workspace/semanticTokens/refresh` | 服务端→客户端 | 通知重新拉取语义 Token |
| `workspace/inlayHint/refresh` | 服务端→客户端 | 通知重新拉取内联提示 |
| `workspace/codeLens/refresh` | 服务端→客户端 | 通知重新拉取代码透镜 |
| `workspace/diagnostic/refresh` | 服务端→客户端 | 通知重新拉取诊断 |

**触发时机**: 文件变更时 `lsp_send_refresh_on_change()` 一次性发送 4 个通知。可通过 `shadow/triggerRefresh` 手动触发。

---

## 17. 自定义方法

服务端实现了多个以 `shadow/` 为前缀的自省和测试方法，用于调试和验证 LSP 功能。

### 17.1 shadow/cacheStats

**方法**: `shadow/cacheStats`（请求）

**说明**: 查询编译缓存统计。

**响应**:
```jsonc
{
  "cacheSize": 32,
  "validSlots": 3,
  "recompiles": 15,
  "cacheHits": 28,
  "rounds": 43
}
```

---

### 17.2 shadow/memStats

**方法**: `shadow/memStats`（请求）

**说明**: 查询内存和 GC 统计。

**响应**:
```jsonc
{
  "rounds": 43,
  "gcCollects": 5,
  "gcCalls": 43,
  "recompiles": 15,
  "cacheHits": 28
}
```

---

### 17.3 shadow/docVersion

**方法**: `shadow/docVersion`（请求）

**说明**: 查询文档当前版本号。

**参数**: `{ "uri": "file:///C:/proj/main.shadow" }`

**响应**: `{ "version": 2 }`（未打开返回 -1）

---

### 17.4 shadow/triggerRefresh

**方法**: `shadow/triggerRefresh`（请求）

**说明**: 手动触发 4 个 refresh 通知（测试/调试用）。

**响应**: `true`

---

### 17.5 shadow/testProgress

**方法**: `shadow/testProgress`（请求）

**说明**: 测试进度报告工作流（创建→50%→结束）。

**响应**: `{ "token": "progress-1" }`

---

### 17.6 shadow/testShowDocument

**方法**: `shadow/testShowDocument`（请求）

**说明**: 测试 window/showDocument 请求。

**参数**: `{ "uri": "file:///C:/proj/main.shadow", "selection": {...} }`

**响应**: `{ "success": true }`

---

### 17.7 shadow/testTelemetry

**方法**: `shadow/testTelemetry`（请求）

**说明**: 测试 telemetry/event 通知。

**响应**: `true`（同时发送 telemetry/event 通知）

---

### 17.8 其他测试方法

| 方法 | 说明 |
|------|------|
| `shadow/testNotifications` | 测试 showMessage + logMessage |
| `shadow/diagVersion` | 查询诊断版本追踪状态 |
| `shadow/testMessageRequest` | 测试 showMessageRequest |
| `shadow/testLogTrace` | 测试 logTrace（自动设为 verbose） |
| `shadow/testWorkspaceFolders` | 测试 workspaceFolders 拉取 |
| `shadow/testCancel` | 查询已取消的请求 ID 列表 |
| `shadow/testSpkResolve` | 测试 SPK 导入路径解析 |

---

## 18. SPK 包管理命令

`shadow.exe` 支持通过命令行子命令管理 `.spk` 包（ZIP STORE 格式）。扩展通过命令面板调用这些功能。

### 18.1 shadow pack

**命令行**: `shadow.exe pack <dir> <out.spk>`

**说明**: 将目录打包为 `.spk` 包。

**参数**:
- `<dir>` — 要打包的源目录
- `<out.spk>` — 输出 `.spk` 文件路径

**实现**: `rt_zip_pack_dir(dir, out)` — 基于 miniz 库的 ZIP STORE 打包。

### 18.2 shadow unpack

**命令行**: `shadow.exe unpack <pkg.spk> <dir>`

**说明**: 将 `.spk` 包解包到目录。

**参数**:
- `<pkg.spk>` — `.spk` 包文件路径
- `<dir>` — 解包目标目录

**实现**: `rt_zip_extract_to_dir(spk, dir)` — 基于 miniz 库的 ZIP 解包。

### 18.3 shadow list

**命令行**: `shadow.exe list <pkg.spk>`

**说明**: 列出 `.spk` 包内文件名（换行分隔）。

**参数**:
- `<pkg.spk>` — `.spk` 包文件路径

**实现**: `rt_zip_list_files(spk)` — 遍历 ZIP 中央目录，输出文件名列表。

### 18.4 SPK 导入解析

在 LSP 上下文中，`lsp_resolve_spk_import(imp_path, current_uri)` 解析 `.spk` 包中的 import 路径：

1. 检测 import 路径是否指向 `.spk` 文件
2. 调用 `main_spk_ensure_extracted` 解包到缓存目录（`<name>_spk_extracted/`）
3. 从缓存目录读取 import 的 `.shadow` 文件
4. 幂等：通过 `.spk_extracted` sentinel 文件避免重复解包
