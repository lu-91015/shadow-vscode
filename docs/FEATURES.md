# 功能清单

> 本文档列出 shadow-vscode 扩展提供的所有功能，按类别分组，所有功能均已实现（状态 ✅）。

---

## 目录

1. [语法与编辑体验](#1-语法与编辑体验)
2. [代码补全](#2-代码补全)
3. [悬停与签名](#3-悬停与签名)
4. [跳转导航](#4-跳转导航)
5. [引用与重命名](#5-引用与重命名)
6. [代码操作与透镜](#6-代码操作与透镜)
7. [格式化](#7-格式化)
8. [诊断](#8-诊断)
9. [语义着色](#9-语义着色)
10. [内联功能](#10-内联功能)
11. [类型与调用层次](#11-类型与调用层次)
12. [符号与导航](#12-符号与导航)
13. [颜色与联动](#13-颜色与联动)
14. [文件操作](#14-文件操作)
15. [工作区与进度](#15-工作区与进度)
16. [SPK 包管理](#16-spk-包管理)

---

## 1. 语法与编辑体验

| 功能 | 状态 | 说明 |
|------|------|------|
| 语法高亮（TextMate 语法） | ✅ | 基于 TextMate 语法的完整 `.shadow` 文件语法着色，覆盖关键字、字符串、注释、数字、函数名、类型名等 |
| 括号自动匹配 | ✅ | `{}`、`[]`、`()`、`""`、`''` 的自动闭合和配对高亮 |
| 自动缩进 | ✅ | 基于大括号深度的自动缩进规则（`{` 增加缩进，`}` 减少缩进） |
| 代码折叠 | ✅ | 基于语法结构的折叠范围（函数体、结构体块、impl 块等） |
| 注释支持 | ✅ | 行注释 `//` 和块注释 `/* */` |
| 选区扩展 | ✅ | 语义化逐层选区扩大（标识符 → 表达式 → 语句 → 函数体 → 文件），递归 parent 链 |

---

## 2. 代码补全

| 功能 | 状态 | 说明 |
|------|------|------|
| 函数补全 | ✅ | 补全已定义的函数名，含 snippet insertText（`funcName(${1:param1}, ${2:param2})`），支持 Tab 跳转参数 |
| 结构体补全 | ✅ | 补全已定义的结构体名 |
| 枚举补全 | ✅ | 补全已定义的枚举名 |
| 关键字补全 | ✅ | 补全语言关键字（if/else/while/for/fn/let/struct/enum/impl/match/return 等） |
| 类型补全 | ✅ | 补全内置类型名（int/float/double/long/char/string/bool/any/void 等） |
| 成员补全 | ✅ | `expr.` 模式触发，解析 expr 类型后列出结构体字段；支持链式 `a.b.` 访问 |
| 结构体字面量补全 | ✅ | 光标在 `StructName {` 之后时，列出结构体字段补全 |
| 局部变量补全 | ✅ | 遍历当前函数体收集局部变量和参数，优先展示 |
| 跨文件补全 | ✅ | 递归编译 import 链，合并 import 文件中的符号 |
| 前缀过滤 | ✅ | 根据光标前缀做 `starts_with` 过滤 |
| sortText 排序 | ✅ | 局部变量/参数="0"，函数/全局变量="1"，结构体/枚举="2"，关键字="3"，类型="4" |
| 补全项 resolve | ✅ | `completionItem/resolve` 延迟加载函数签名 detail + 文档注释 documentation |
| 触发字符 | ✅ | `.` 和空格 触发补全 |

---

## 3. 悬停与签名

| 功能 | 状态 | 说明 |
|------|------|------|
| 悬停提示（Markdown 格式） | ✅ | 返回 `kind:"markdown"` 的 Hover，支持 Markdown 渲染 |
| 函数签名悬停 | ✅ | 悬停函数名时显示 `fn add(a: int, b: int) -> int` 完整签名 |
| 结构体定义悬停 | ✅ | 悬停结构体名时显示多行格式（字段分行：`struct Name {\n  x: int,\n  y: int,\n}`） |
| 枚举定义悬停 | ✅ | 悬停枚举名时显示多行格式（变体分行：`enum Color {\n  Red,\n  Green,\n}`） |
| 变量声明悬停 | ✅ | 悬停变量时显示 `let varname: type` 格式 |
| 文档注释提取 | ✅ | 从函数定义前提取 `//` 文档注释，作为悬停内容的一部分 |
| 签名帮助 | ✅ | 输入 `(` 或 `,` 时触发，显示函数参数签名 |
| 活跃参数追踪 | ✅ | 从光标位置向左扫描到 `(`，统计逗号确定 `activeParameter`，高亮当前参数 |
| 签名文档注释 | ✅ | 从函数定义前提取 `//` 文档注释作为 SignatureInformation.documentation |

---

## 4. 跳转导航

| 功能 | 状态 | 说明 |
|------|------|------|
| 跳转定义 | ✅ | 跳转到函数/变量/结构体字段/枚举变体的定义位置 |
| 跳转声明 | ✅ | 区分 import 符号，跳转到 import 声明语句位置 |
| 跳转类型定义 | ✅ | 跳转到变量的类型定义（StructDef/EnumDef） |
| 跳转实现 | ✅ | 跳转到 trait 的实现块（遍历 trait_impls 匹配类型名） |
| 文档高亮 | ✅ | 高亮当前文档中同一符号的所有出现 |
| 文档链接 | ✅ | import 路径可点击跳转，使用四级回退路径解析 |
| 文档链接 resolve | ✅ | 延迟加载文档链接的 target URI |

---

## 5. 引用与重命名

| 功能 | 状态 | 说明 |
|------|------|------|
| 查找引用（跨文件） | ✅ | 搜索当前文档 + 已打开文档 + import 链 + 工作区 `.shadow` 文件（递归深度 3） |
| 重命名（跨文件） | ✅ | 扫描工作区所有 `.shadow` 文件生成 WorkspaceEdit |
| prepareRename 验证 | ✅ | 验证光标位置是否可重命名，关键字拦截（关键字返回 null） |

---

## 6. 代码操作与透镜

| 功能 | 状态 | 说明 |
|------|------|------|
| 代码操作（快速修复） | ✅ | 扫描诊断中的错误，提供自动修复建议 |
| 修复：return without value | ✅ | 插入 `return 0;` |
| 修复：undefined variable | ✅ | 插入 `let varname = 0;` 声明 |
| 修复：缺 `)` | ✅ | 在诊断位置插入 `)` |
| 修复：缺 `}` | ✅ | 在诊断位置插入 `}` |
| 修复：类型不匹配 | ✅ | 插入 `as` 类型转换 |
| codeAction/resolve | ✅ | 延迟加载 codeAction 详情（文档注释 tooltip） |
| 代码透镜（引用计数） | ✅ | 对每个函数定义计算引用数，显示 "references: N" |
| codeLens/resolve | ✅ | 延迟加载 codeLens tooltip |
| workspace/executeCommand | ✅ | 支持 `shadow.showReferences`、`shadow.formatDocument`、`shadow.applyEdit` 命令 |
| workspace/applyEdit | ✅ | 服务端发起编辑请求（如批量重构） |

---

## 7. 格式化

| 功能 | 状态 | 说明 |
|------|------|------|
| 全文格式化 | ✅ | 基于大括号深度缩进修正 + tab 转空格 + 运算符空格 + 行尾 trim |
| 范围格式化 | ✅ | 仅格式化指定行范围 |
| 输入时格式化 | ✅ | `}` 触发重缩进当前行+下一行；`\n` 触发回车后缩进修正（检查上一行是否以 `{` 结尾） |
| 保存时格式化 | ✅ | `willSaveWaitUntil` 返回格式化 TextEdit[] |
| 格式化配置 | ✅ | 支持配置 tabSize 和 insertSpaces |

**格式化规则**:
1. Tab → 空格转换（按 tabSize 配置）
2. 基于大括号深度的缩进修正
3. 运算符两侧空格规整
4. 行尾空白 trim

---

## 8. 诊断

| 功能 | 状态 | 说明 |
|------|------|------|
| 推送式诊断（push） | ✅ | `publishDiagnostics` 在 didOpen/didChange/didSave 后自动推送 |
| 拉取式诊断（pull） | ✅ | `textDocument/diagnostic`（LSP 3.17），返回 FullDocumentDiagnosticReport（含 resultId） |
| 工作区诊断 | ✅ | `workspace/diagnostic` 返回所有已打开文档 + 工作区文件的诊断 |
| import 链诊断 | ✅ | 遍历 import 文件独立编译，为每个文件推送 publishDiagnostics |
| 诊断版本追踪 | ✅ | publishDiagnostics 附带文档版本号，pull 诊断合并 import 链诊断 |
| 诊断刷新 | ✅ | `workspace/diagnostic/refresh` 通知客户端重新拉取 |
| 诊断配置 | ✅ | 支持 warnOnly（仅警告模式）和 maxItems（最大条目数）配置 |

---

## 9. 语义着色

| 功能 | 状态 | 说明 |
|------|------|------|
| 完整语义 Token | ✅ | `semanticTokens/full` 返回完整 token 数据（9 种类型：keyword/variable/function/struct/enum/string/number/type/comment） |
| 增量语义 Token | ✅ | `semanticTokens/full/delta` 基于 resultId 判断变化，计算 diff 生成最小 edits |
| 范围语义 Token | ✅ | `semanticTokens/range` 按行范围过滤 token |
| 语义 Token 刷新 | ✅ | `workspace/semanticTokens/refresh` 通知客户端重新拉取 |

**语义 Token 类型**:

| 索引 | 类型 | 说明 |
|------|------|------|
| 0 | keyword | 关键字 |
| 1 | variable | 变量 |
| 2 | function | 函数 |
| 3 | struct | 结构体 |
| 4 | enum | 枚举 |
| 5 | string | 字符串 |
| 6 | number | 数字 |
| 7 | type | 类型名 |
| 8 | comment | 注释 |

---

## 10. 内联功能

| 功能 | 状态 | 说明 |
|------|------|------|
| 内联提示 | ✅ | `inlayHint` 在代码中显示变量类型推断结果 |
| inlayHint/resolve | ✅ | 延迟加载 inlayHint 类型 tooltip |
| 内联提示刷新 | ✅ | `workspace/inlayHint/refresh` 通知客户端重新拉取 |
| 内联补全 | ✅ | `inlineCompletion` 提取光标前缀匹配函数名，生成函数调用骨架（灰色预览） |
| 内联值 | ✅ | `inlineValue` 调试时为变量生成 InlineValueText（range + text） |

---

## 11. 类型与调用层次

| 功能 | 状态 | 说明 |
|------|------|------|
| 准备类型层次 | ✅ | `prepareTypeHierarchy` 光标处结构体/枚举返回 TypeHierarchyItem |
| 查找父类型 | ✅ | `typeHierarchy/supertypes` 遍历 trait_impls 查找类型的父 trait |
| 查找子类型 | ✅ | `typeHierarchy/subtypes` 遍历 trait_impls 查找 trait 的实现类型 |
| 准备调用层次 | ✅ | `prepareCallHierarchy` 光标处函数返回 CallHierarchyItem |
| 查找调用者 | ✅ | `callHierarchy/incomingCalls` 搜索 import 链查找调用目标函数的代码 |
| 查找被调用者 | ✅ | `callHierarchy/outgoingCalls` 分析函数体内的函数调用 |

---

## 12. 符号与导航

| 功能 | 状态 | 说明 |
|------|------|------|
| 文档符号 | ✅ | `documentSymbol` 当前文件的层级大纲（函数/结构体/枚举/字段），支持 children 嵌套 |
| 工作区符号 | ✅ | `workspace/symbol` 跨文件符号搜索（函数 kind=12、结构体 kind=23、枚举 kind=10） |
| workspaceSymbol/resolve | ✅ | 延迟加载符号详情（添加 containerName） |
| 工作区符号跨文件搜索 | ✅ | 递归扫描工作区 `.shadow` 文件（最大深度 3），含未打开文件 |
| 折叠范围 | ✅ | `foldingRange` 基于大括号匹配和函数体范围 |
| 选区扩展 | ✅ | `selectionRange` 递归 parent 链（标识符 → 表达式 → 语句 → 函数体 → 文件） |
| 文档高亮 | ✅ | `documentHighlight` 高亮同一符号的所有出现（Text/Read/Write） |

---

## 13. 颜色与联动

| 功能 | 状态 | 说明 |
|------|------|------|
| 颜色字面量识别 | ✅ | `documentColor` 扫描 `#RGB` / `#RRGGBB` / `#RRGGBBAA` 颜色字面量，返回 RGBA 浮点值 |
| 颜色格式展示 | ✅ | `colorPresentation` 返回 hex（`#RRGGBB` 或 `#RRGGBBAA`）和 rgb() 格式 |
| 联动编辑 | ✅ | `linkedEditingRange` 直接扫描源码匹配同名标识符，返回精确 Range + wordPattern |
| 符号唯一标识 | ✅ | `moniker` 返回 `{scheme:"shadow", identifier:"module/symbol"}` 跨项目唯一标识 |

---

## 14. 文件操作

| 功能 | 状态 | 说明 |
|------|------|------|
| 文件创建前请求 | ✅ | `willCreateFiles` 返回 null（允许创建） |
| 文件创建后通知 | ✅ | `didCreateFiles` 接收通知 |
| 文件重命名前请求 | ✅ | `willRenameFiles` 返回 null（允许重命名） |
| 文件重命名后通知 | ✅ | `didRenameFiles` 迁移文档存储（旧 URI → 新 URI），失效旧缓存，迁移版本号 |
| 文件删除前请求 | ✅ | `willDeleteFiles` 返回 null（允许删除） |
| 文件删除后通知 | ✅ | `didDeleteFiles` 从文档存储移除 URI，清理缓存和文件监听条目 |
| 文件监听（原生） | ✅ | C++ 后台线程 `ReadDirectoryChangesW` 实时监控目录变更 |
| 文件监听（轮询） | ✅ | mtime 轮询检测 import 链文件变更，变更时失效缓存 |
| import 路径解析 | ✅ | 四级回退：直接读取 → 加 `.shadow` → 相对目录 → workspace root |
| didChangeWatchedFiles | ✅ | 接收客户端文件监听通知，失效缓存并发送 4 个 refresh 通知 |

---

## 15. 工作区与进度

| 功能 | 状态 | 说明 |
|------|------|------|
| 工作区文件夹支持 | ✅ | `workspaceFolders` 多根工作区，`didChangeWorkspaceFolders` 动态更新 |
| 配置拉取 | ✅ | `workspace/configuration` 服务端向客户端拉取 formatting/diagnostics/completion 配置 |
| 配置推送 | ✅ | `workspace/didChangeConfiguration` 接收客户端配置变更通知 |
| 进度报告 | ✅ | `$/progress` + `window/workDoneProgress/create` 创建→报告→结束完整工作流 |
| 进度取消 | ✅ | `window/workDoneProgress/cancel` 客户端取消进度 |
| 显示消息 | ✅ | `window/showMessage` 在编辑器中显示消息通知 |
| 消息请求 | ✅ | `window/showMessageRequest` 显示带按钮的消息，等待用户选择 |
| 日志消息 | ✅ | `window/logMessage` 输出日志到输出面板 |
| 显示文档 | ✅ | `window/showDocument` 服务端请求客户端打开/聚焦文件（含选区） |
| 遥测事件 | ✅ | `telemetry/event` 发送遥测数据 |
| Trace 控制 | ✅ | `$/setTrace` 设置 trace 级别，`$/logTrace` 输出 trace 日志 |
| 请求取消 | ✅ | `$/cancelRequest` 取消正在处理的请求 |
| workspaceFolders 拉取 | ✅ | 服务端主动向客户端拉取工作区文件夹列表 |
| Refresh 通知（4 种） | ✅ | semanticTokens/inlayHint/codeLens/diagnostic refresh 通知 |

---

## 16. SPK 包管理

| 功能 | 状态 | 说明 |
|------|------|------|
| SPK 打包 | ✅ | `shadow pack <dir> <out.spk>` 将目录打包为 `.spk`（ZIP STORE 格式） |
| SPK 解包 | ✅ | `shadow unpack <pkg.spk> <dir>` 将 `.spk` 解包到目录 |
| SPK 列表 | ✅ | `shadow list <pkg.spk>` 列出包内文件名 |
| SPK 导入解析 | ✅ | LSP 上下文中解析 `.spk` 包中的 import 路径，幂等解包到缓存目录 |
| SPK 包依赖支持 | ✅ | 编译时自动解包 `.spk` 依赖包并读取其中的 `.shadow` 文件 |
| SPK native 文件支持 | ✅ | 从 `.spk` 包的 `[native]` 节收集 native 源文件，编译为 `.o` 追加到链接命令 |

---

## 功能统计

| 类别 | 功能数量 |
|------|----------|
| 语法与编辑体验 | 6 |
| 代码补全 | 13 |
| 悬停与签名 | 9 |
| 跳转导航 | 7 |
| 引用与重命名 | 3 |
| 代码操作与透镜 | 11 |
| 格式化 | 5 |
| 诊断 | 7 |
| 语义着色 | 4 |
| 内联功能 | 5 |
| 类型与调用层次 | 6 |
| 符号与导航 | 7 |
| 颜色与联动 | 4 |
| 文件操作 | 10 |
| 工作区与进度 | 14 |
| SPK 包管理 | 6 |
| **合计** | **117** |

所有功能均已实现并通过测试验证。
