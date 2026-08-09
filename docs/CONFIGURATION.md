# 配置说明

> 本文档列出 shadow-vscode 扩展的所有配置选项，包含配置项名称、类型、默认值、说明和使用示例。

---

## 目录

1. [配置总览](#1-配置总览)
2. [编译器配置](#2-编译器配置)
3. [日志配置](#3-日志配置)
4. [格式化配置](#4-格式化配置)
5. [诊断配置](#5-诊断配置)
6. [补全配置](#6-补全配置)
7. [工作区配置](#7-工作区配置)
8. [配置示例](#8-配置示例)

---

## 1. 配置总览

所有配置项均以 `shadow.` 为前缀，在 VSCode 设置中搜索 `shadow` 即可找到。

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `shadow.compilerPath` | string | 自动检测 | shadow.exe 编译器路径 |
| `shadow.trace.server` | enum | `"off"` | 语言服务器日志级别 |
| `shadow.formatting.tabSize` | number | `4` | 格式化缩进宽度 |
| `shadow.formatting.insertSpaces` | boolean | `true` | 使用空格代替 Tab |
| `shadow.diagnostics.warnOnly` | boolean | `false` | 仅显示警告模式 |
| `shadow.diagnostics.maxItems` | number | `100` | 最大诊断条目数 |
| `shadow.completion.keywords` | boolean | `true` | 补全列表中是否包含关键字 |
| `shadow.completion.maxItems` | number | `50` | 最大补全项数 |
| `shadow.workspace.maxScanDepth` | number | `3` | 工作区扫描最大深度 |

---

## 2. 编译器配置

### shadow.compilerPath

| 属性 | 值 |
|------|-----|
| **类型** | `string` |
| **默认值** | 自动检测 |
| **Scope** | `machine` |
| **说明** | Shadow 编译器 `shadow.exe` 的完整路径 |

**自动检测逻辑**（不硬编码固定安装路径）：

当未配置此项时，扩展会尝试按以下顺序自动检测 `shadow.exe`：

1. 环境变量 `SHADOW_COMPILER`（`shadow.exe` 完整路径）
2. 环境变量 `SHADOW_HOME`（安装根目录，自动定位 `build/shadow.exe` / `bin/shadow`）
3. 设置项 `shadow.compilerPath`
4. 扩展同级目录的 `shadow-0.5/build/shadow.exe`（开发环境）
5. 当前工作区目录下的 `shadow.exe` / `shadow-0.5/build/shadow.exe`
6. 系统 PATH 环境变量中的 `shadow.exe` / `shadow`

**环境变量配置示例**：

```bash
# Windows (PowerShell)
$env:SHADOW_COMPILER = "D:\shadow\shadow-0.5\build\shadow.exe"
$env:SHADOW_HOME = "D:\shadow\shadow-0.5"

# Linux/macOS
export SHADOW_COMPILER=/opt/shadow/bin/shadow
export SHADOW_HOME=/opt/shadow
```

**手动配置示例**：

```jsonc
// Windows
"shadow.compilerPath": "C:\\shadow\\shadow-0.5\\build\\shadow.exe"

// Linux/macOS
"shadow.compilerPath": "/usr/local/bin/shadow"

// 使用相对路径（相对于工作区根目录）
"shadow.compilerPath": "./shadow.exe"
```

**注意事项**：
- 路径中包含空格时无需额外引号（JSON 字符串已处理）
- Windows 路径建议使用正斜杠 `/` 或双反斜杠 `\\`
- 若路径错误，扩展会在输出面板显示错误消息
- 修改此配置后需要重新加载窗口（`Ctrl+Shift+P` → `Developer: Reload Window`）

---

## 3. 日志配置

### shadow.trace.server

| 属性 | 值 |
|------|-----|
| **类型** | `enum` |
| **可选值** | `"off"` / `"messages"` / `"verbose"` |
| **默认值** | `"off"` |
| **Scope** | `window` |
| **说明** | 语言服务器的 JSON-RPC 通信日志级别 |

**各级别说明**：

| 级别 | 记录内容 | 适用场景 |
|------|----------|----------|
| `"off"` | 不记录任何日志 | 日常使用（默认） |
| `"messages"` | 仅记录请求/响应的方法名 | 一般调试 |
| `"verbose"` | 记录完整的请求/响应 JSON 内容 | 深度调试、问题排查 |

**查看日志**：

1. 打开输出面板：`Ctrl+Shift+U`
2. 在右侧下拉菜单中选择 "Shadow Language Server"
3. 日志实时显示在此面板中

**verbose 级别示例输出**：

```
[Trace - 10:30:15 AM] Sending request 'textDocument/completion - (5)'.
Params: {"textDocument":{"uri":"file:///C:/proj/main.shadow"},"position":{"line":10,"character":5}}

[Trace - 10:30:15 AM] Received response 'textDocument/completion - (5)' in 12ms.
Result: {"isIncomplete":false,"items":[{"label":"add","kind":3,...}]}
```

**性能提示**：`"verbose"` 级别会产生大量日志输出，可能影响性能。调试完成后建议恢复为 `"off"`。

---

## 4. 格式化配置

### shadow.formatting.tabSize

| 属性 | 值 |
|------|-----|
| **类型** | `number` |
| **默认值** | `4` |
| **最小值** | `1` |
| **最大值** | `8` |
| **Scope** | `window` |
| **说明** | 格式化时每个缩进级别使用的空格数 |

**效果**：

```
// tabSize = 4（默认）
fn main() -> int {
    let x = 1;
    return 0;
}

// tabSize = 2
fn main() -> int {
  let x = 1;
  return 0;
}
```

此配置影响以下格式化操作：
- 全文格式化（`Shift+Alt+F`）
- 范围格式化（`Ctrl+K Ctrl+F`）
- 输入时格式化（`}` / `;` / `:` 触发）
- 保存时格式化（`willSaveWaitUntil`）

---

### shadow.formatting.insertSpaces

| 属性 | 值 |
|------|-----|
| **类型** | `boolean` |
| **默认值** | `true` |
| **Scope** | `window` |
| **说明** | 使用空格代替 Tab 字符进行缩进 |

| 值 | 效果 |
|----|------|
| `true` | Tab → 空格转换（按 `tabSize` 配置的空格数） |
| `false` | 保留 Tab 字符 |

**注意**：服务端的格式化器会从 VSCode 的 `FormattingOptions` 中读取 `tabSize` 和 `insertSpaces`，同时也会从 `workspace/configuration` 拉取的 `shadow.formatting` 配置段中读取。两者保持一致以获得最佳效果。

---

## 5. 诊断配置

### shadow.diagnostics.warnOnly

| 属性 | 值 |
|------|-----|
| **类型** | `boolean` |
| **默认值** | `false` |
| **Scope** | `window` |
| **说明** | 仅警告模式：将所有 Error 级别的诊断降级为 Warning |

| 值 | 效果 |
|----|------|
| `false` | 正常模式：Error 显示为红色波浪线，Warning 显示为黄色波浪线 |
| `true` | 仅警告模式：所有诊断降级为 Warning 级别 |

**适用场景**：当代码中有大量已知错误但需要继续编辑时，可暂时开启此模式以减少干扰。

---

### shadow.diagnostics.maxItems

| 属性 | 值 |
|------|-----|
| **类型** | `number` |
| **默认值** | `100` |
| **最小值** | `1` |
| **最大值** | `1000` |
| **Scope** | `window` |
| **说明** | 每个文件推送的最大诊断条目数 |

**说明**：
- 当诊断条目超过此值时，仅显示前 `maxItems` 条
- 设置较小的值可提升大文件的编辑性能（减少诊断渲染开销）
- 设置较大的值可确保不遗漏任何错误

**示例**：
```jsonc
// 仅显示前 50 条诊断（适合大文件）
"shadow.diagnostics.maxItems": 50

// 显示所有诊断（最多 1000 条）
"shadow.diagnostics.maxItems": 1000
```

---

## 6. 补全配置

### shadow.completion.keywords

| 属性 | 值 |
|------|-----|
| **类型** | `boolean` |
| **默认值** | `true` |
| **Scope** | `window` |
| **说明** | 补全列表中是否包含语言关键字 |

| 值 | 效果 |
|----|------|
| `true` | 补全列表包含 `if`、`else`、`while`、`fn`、`let`、`struct` 等关键字 |
| `false` | 补全列表仅包含符号（函数、变量、类型等），不含关键字 |

**关键字列表**：`if`、`else`、`while`、`for`、`return`、`break`、`continue`、`match`、`fn`、`let`、`struct`、`enum`、`impl`、`trait`、`import`、`pub`、`extern`、`as`、`kimo`

---

### shadow.completion.maxItems

| 属性 | 值 |
|------|-----|
| **类型** | `number` |
| **默认值** | `50` |
| **最小值** | `1` |
| **最大值** | `200` |
| **Scope** | `window` |
| **说明** | 补全列表中显示的最大条目数 |

**说明**：
- 当匹配的补全项超过此值时，仅显示前 `maxItems` 项
- 设置较小的值可提升补全弹窗的响应速度
- 设置较大的值可确保所有匹配项都可见

---

## 7. 工作区配置

### shadow.workspace.maxScanDepth

| 属性 | 值 |
|------|-----|
| **类型** | `number` |
| **默认值** | `3` |
| **最小值** | `1` |
| **最大值** | `10` |
| **Scope** | `window` |
| **说明** | 工作区符号搜索和跨文件引用查找时的目录递归扫描最大深度 |

**影响的功能**：
- `workspace/symbol` — 工作区符号搜索
- `textDocument/references` — 跨文件引用查找
- `textDocument/rename` — 跨文件重命名
- `workspace/diagnostic` — 工作区诊断

| 值 | 扫描范围 | 适用场景 |
|----|----------|----------|
| `1` | 仅扫描工作区根目录 | 扁平项目结构 |
| `2` | 扫描根目录 + 一级子目录 | 中等项目 |
| `3`（默认） | 扫描根目录 + 两级子目录 | 标准项目 |
| `5` | 扫描根目录 + 四级子目录 | 深层嵌套项目 |
| `10` | 扫描根目录 + 九级子目录 | 极端深层项目 |

**性能提示**：
- 较大的深度会增加扫描时间，特别是在大型工作区中
- 建议根据实际项目结构调整，不要设置过大的值
- 对于使用 `node_modules` 等大型依赖目录的项目，建议保持默认值或减小深度

---

## 8. 配置示例

### 8.1 推荐配置（日常开发）

```jsonc
{
  "shadow.compilerPath": "C:\\shadow\\shadow-0.5\\shadow.exe",
  "shadow.trace.server": "off",
  "shadow.formatting.tabSize": 4,
  "shadow.formatting.insertSpaces": true,
  "shadow.diagnostics.warnOnly": false,
  "shadow.diagnostics.maxItems": 100,
  "shadow.completion.keywords": true,
  "shadow.completion.maxItems": 50,
  "shadow.workspace.maxScanDepth": 3
}
```

### 8.2 调试配置（问题排查）

```jsonc
{
  "shadow.compilerPath": "C:\\shadow\\shadow-0.5\\shadow.exe",
  "shadow.trace.server": "verbose",
  "shadow.diagnostics.maxItems": 200,
  "shadow.completion.maxItems": 100
}
```

### 8.3 大文件优化配置

```jsonc
{
  "shadow.diagnostics.maxItems": 30,
  "shadow.completion.maxItems": 20,
  "shadow.workspace.maxScanDepth": 2
}
```

### 8.4 2 空格缩进配置

```jsonc
{
  "shadow.formatting.tabSize": 2,
  "shadow.formatting.insertSpaces": true
}
```

### 8.5 工作区配置文件

在项目根目录创建 `.vscode/settings.json`，可为不同项目使用不同的配置：

```jsonc
// .vscode/settings.json
{
  "shadow.compilerPath": "${workspaceFolder}/shadow.exe",
  "shadow.trace.server": "messages",
  "shadow.formatting.tabSize": 4,
  "shadow.workspace.maxScanDepth": 5
}
```

### 8.6 配置优先级

VSCode 配置的优先级从高到低：

1. **文件夹设置**（`workspace scope`）— `.vscode/settings.json`
2. **用户设置**（`user scope`）— 全局用户配置
3. **默认值**

对于 `machine` scope 的配置（如 `shadow.compilerPath`），仅在用户设置中生效，不受工作区设置影响。

### 8.7 通过 Language Server 传递配置

配置通过 LSP 协议传递给语言服务器：

1. **初始化时**：客户端在 `initialize` 请求中不发送配置
2. **拉取**：服务端通过 `workspace/configuration` 请求向客户端拉取 `shadow.formatting`、`shadow.diagnostics`、`shadow.completion` 配置段
3. **推送**：客户端在配置变更时发送 `workspace/didChangeConfiguration` 通知

服务端接收配置后，将其应用于：
- 格式化：读取 `tabSize` 和 `insertSpaces`
- 诊断：读取 `warnOnly` 和 `maxItems`
- 补全：读取 `keywords` 和 `maxItems`

### 8.8 package.json 配置声明

以上所有配置项在扩展的 `package.json` 中声明如下：

```jsonc
"contributes": {
  "configuration": {
    "title": "Shadow",
    "properties": {
      "shadow.compilerPath": {
        "type": "string",
        "default": "",
        "description": "Shadow 编译器 (shadow.exe) 的路径。留空则自动检测。",
        "scope": "machine"
      },
      "shadow.trace.server": {
        "type": "string",
        "enum": ["off", "messages", "verbose"],
        "default": "off",
        "description": "语言服务器的日志级别。",
        "scope": "window"
      },
      "shadow.formatting.tabSize": {
        "type": "number",
        "default": 4,
        "minimum": 1,
        "maximum": 8,
        "description": "格式化时每个缩进级别使用的空格数。",
        "scope": "window"
      },
      "shadow.formatting.insertSpaces": {
        "type": "boolean",
        "default": true,
        "description": "使用空格代替 Tab 字符进行缩进。",
        "scope": "window"
      },
      "shadow.diagnostics.warnOnly": {
        "type": "boolean",
        "default": false,
        "description": "仅警告模式：将所有 Error 级别的诊断降级为 Warning。",
        "scope": "window"
      },
      "shadow.diagnostics.maxItems": {
        "type": "number",
        "default": 100,
        "minimum": 1,
        "maximum": 1000,
        "description": "每个文件推送的最大诊断条目数。",
        "scope": "window"
      },
      "shadow.completion.keywords": {
        "type": "boolean",
        "default": true,
        "description": "补全列表中是否包含语言关键字。",
        "scope": "window"
      },
      "shadow.completion.maxItems": {
        "type": "number",
        "default": 50,
        "minimum": 1,
        "maximum": 200,
        "description": "补全列表中显示的最大条目数。",
        "scope": "window"
      },
      "shadow.workspace.maxScanDepth": {
        "type": "number",
        "default": 3,
        "minimum": 1,
        "maximum": 10,
        "description": "工作区符号搜索和跨文件引用查找时的目录递归扫描最大深度。",
        "scope": "window"
      }
    }
  }
}
```
