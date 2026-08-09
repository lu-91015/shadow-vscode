# 开发指南

> 本文档面向 shadow-vscode 扩展的开发者，涵盖环境搭建、项目结构、构建调试、功能开发、语法高亮、代码片段、测试和打包发布等完整开发流程。

---

## 目录

1. [前置条件](#1-前置条件)
2. [项目搭建](#2-项目搭建)
3. [项目结构](#3-项目结构)
4. [构建与调试](#4-构建与调试)
5. [添加新功能](#5-添加新功能)
6. [修改语法高亮](#6-修改语法高亮)
7. [添加代码片段](#7-添加代码片段)
8. [测试指南](#8-测试指南)
9. [打包指南](#9-打包指南)
10. [发布指南](#10-发布指南)

---

## 1. 前置条件

### 1.1 必需工具

| 工具 | 最低版本 | 说明 |
|------|----------|------|
| **Node.js** | 18.0.0+ | JavaScript 运行时，用于编译 TypeScript 扩展代码 |
| **npm** | 9.0.0+ | 包管理器（随 Node.js 安装） |
| **VSCode** | 1.75.0+ | 开发和调试扩展的编辑器 |
| **shadow.exe** | 0.5.0+ | 已构建的 Shadow 编译器（含 `--lsp` 模式） |

### 1.2 可选工具

| 工具 | 说明 |
|------|------|
| **Git** | 版本控制 |
| **vsce** (VS Code Extension CLI) | 扩展打包和发布工具，通过 `npm install -g @vscode/vsce` 安装 |
| **esbuild** | JavaScript 打包器，用于构建扩展（随项目依赖安装） |

### 1.3 获取 shadow.exe

`shadow.exe` 是 Shadow 编译器的可执行文件，需要从 shadow-0.5 项目构建：

```bash
# 进入 shadow-0.5 项目目录
cd shadow-0.5

# 执行构建脚本（Windows）
build_shadow.sh

# 构建完成后，shadow.exe 位于项目根目录
# 验证 LSP 模式
shadow.exe --lsp
# 应等待 stdin 输入（JSON-RPC 消息），表示 LSP 服务器已启动
```

构建 `shadow.exe` 需要 LLVM 工具链（llc/clang++，编译期依赖，`-lLLVM-C` 静态链接）和 C++ 编译器（MSVC/MinGW）。运行时**不依赖 LLVM-C.dll**。

---

## 2. 项目搭建

### 2.1 克隆与安装

```bash
# 克隆仓库
git clone <repository-url>
cd shadow-vscode

# 安装依赖
npm install
```

### 2.2 依赖说明

项目 `package.json` 中的关键依赖：

```json
{
  "devDependencies": {
    "@types/vscode": "^1.75.0",          // VSCode API 类型定义
    "@types/node": "^18.0.0",            // Node.js 类型定义
    "typescript": "^5.0.0",              // TypeScript 编译器
    "esbuild": "^0.19.0",                // 打包器
    "@vscode/vsce": "^2.20.0"            // 扩展打包工具
  },
  "dependencies": {
    "vscode-languageclient": "^8.0.0"    // LSP 客户端库
  }
}
```

### 2.3 编译

```bash
# 编译 TypeScript → JavaScript（使用 esbuild 打包）
npm run compile

# 监听模式（开发时自动重编译）
npm run watch

# 生产构建（含最小化）
npm run build
```

`npm run compile` 执行 `esbuild.js` 脚本，将 `src/extension.ts` 打包为 `dist/extension.js`。

### 2.4 esbuild 配置

构建脚本 `esbuild.js` 的核心配置：

```javascript
const esbuild = require('esbuild');

esbuild.build({
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode'],           // vscode 模块由运行时提供
  platform: 'node',
  format: 'cjs',
  sourcemap: true,
  minify: process.env.NODE_ENV === 'production',
}).catch(() => process.exit(1));
```

---

## 3. 项目结构

```
shadow-vscode/
│
├── .vscode/                          # VSCode 工作区配置
│   ├── launch.json                   # 调试配置（F5 启动扩展开发宿主）
│   ├── tasks.json                    # 构建任务定义
│   └── settings.json                 # 推荐的工作区设置
│
├── src/                              # 扩展源代码
│   └── extension.ts                  # 扩展入口点
│
├── syntaxes/                         # 语法高亮定义
│   └── shadow.tmLanguage.json        # TextMate 语法文件
│
├── snippets/                         # 代码片段
│   └── shadow.json                   # Shadow 代码片段
│
├── images/                           # 文档截图和图标
│
├── docs/                             # 项目文档
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT.md
│   ├── LSP_INTERFACE.md
│   ├── FEATURES.md
│   └── CONFIGURATION.md
│
├── language-configuration.json       # 语言配置（括号、注释等）
├── package.json                      # 扩展清单（核心配置）
├── package.nls.json                  # 扩展国际化（可选）
├── tsconfig.json                     # TypeScript 编译配置
├── esbuild.js                        # 构建脚本
├── .vscodeignore                     # 打包时排除的文件
├── .gitignore                        # Git 忽略规则
├── CHANGELOG.md                      # 变更日志
├── LICENSE                           # 许可证
└── README.md                         # 项目说明
```

### 3.1 package.json 核心字段

扩展的 `package.json` 是最重要的配置文件，定义了扩展的所有贡献点：

```jsonc
{
  "name": "shadow-vscode",
  "displayName": "Shadow Language Support",
  "description": "Shadow 语言 VSCode 扩展",
  "version": "0.3.0",
  "publisher": "shadow-lang",
  "engines": { "vscode": "^1.75.0" },
  "categories": ["Programming Languages"],
  "activationEvents": ["onLanguage:shadow"],
  "main": "./dist/extension.js",

  // 语言贡献点
  "contributes": {
    "languages": [{
      "id": "shadow",
      "aliases": ["Shadow", "shadow"],
      "extensions": [".shadow"],
      "configuration": "./language-configuration.json"
    }],

    // 语法高亮
    "grammars": [{
      "language": "shadow",
      "scopeName": "source.shadow",
      "path": "./syntaxes/shadow.tmLanguage.json"
    }],

    // 代码片段
    "snippets": [{
      "language": "shadow",
      "path": "./snippets/shadow.json"
    }],

    // 配置项
    "configuration": {
      "title": "Shadow",
      "properties": {
        "shadow.compilerPath": { ... },
        "shadow.trace.server": { ... },
        "shadow.formatting.tabSize": { ... },
        // ... 其他配置项
      }
    },

    // 命令
    "commands": [
      { "command": "shadow.pack", "title": "Shadow: Pack" },
      { "command": "shadow.unpack", "title": "Shadow: Unpack" },
      { "command": "shadow.list", "title": "Shadow: List Package" }
    ],

    // 菜单
    "menus": {
      "commandPalette": [
        { "command": "shadow.pack" },
        { "command": "shadow.unpack" },
        { "command": "shadow.list" }
      ]
    }
  }
}
```

### 3.2 language-configuration.json

定义 Shadow 语言的基础编辑行为：

```jsonc
{
  "comments": {
    "lineComment": "//",
    "blockComment": ["/*", "*/"]
  },
  "brackets": [
    ["{", "}"],
    ["[", "]"],
    ["(", ")"]
  ],
  "autoClosingPairs": [
    { "open": "{", "close": "}" },
    { "open": "[", "close": "]" },
    { "open": "(", "close": ")" },
    { "open": "\"", "close": "\"", "notIn": ["string"] },
    { "open": "'", "close": "'", "notIn": ["string"] }
  ],
  "surroundingPairs": [
    { "open": "{", "close": "}" },
    { "open": "[", "close": "]" },
    { "open": "(", "close": ")" },
    { "open": "\"", "close": "\"" },
    { "open": "'", "close": "'" }
  ],
  "autoCloseBefore": ";:.,=}])>",
  "indentationRules": {
    "increaseIndentPattern": "^.*\\{[^}\"']*$",
    "decreaseIndentPattern": "^\\s*\\}"
  },
  "folding": {
    "markers": {
      "start": "^\\s*\\{",
      "end": "^\\s*\\}"
    }
  }
}
```

---

## 4. 构建与调试

### 4.1 调试配置 (.vscode/launch.json)

```jsonc
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Run Extension",
      "type": "extensionHost",
      "request": "launch",
      "args": [
        "--extensionDevelopmentPath=${workspaceFolder}"
      ],
      "outFiles": [
        "${workspaceFolder}/dist/**/*.js"
      ],
      "preLaunchTask": "npm: compile"
    }
  ]
}
```

### 4.2 构建任务 (.vscode/tasks.json)

```jsonc
{
  "version": "2.0.0",
  "tasks": [
    {
      "type": "npm",
      "script": "compile",
      "group": {
        "kind": "build",
        "isDefault": true
      },
      "problemMatcher": ["$tsc"]
    },
    {
      "type": "npm",
      "script": "watch",
      "isBackground": true,
      "group": "build",
      "problemMatcher": ["$esbuild-watch"]
    }
  ]
}
```

### 4.3 启动调试

1. **按 F5**（或在调试面板选择 "Run Extension" 配置）
2. VSCode 会启动一个新的扩展开发宿主（Extension Development Host）窗口
3. 在新窗口中打开一个包含 `.shadow` 文件的工作区
4. 扩展自动激活，启动 `shadow.exe --lsp` 语言服务器

### 4.4 调试技巧

#### 查看 Language Server 日志

1. 在扩展开发宿主窗口中，打开输出面板（`Ctrl+Shift+U`）
2. 在右侧下拉菜单中选择 "Shadow Language Server"
3. 设置 `shadow.trace.server` 为 `verbose` 可查看完整 JSON-RPC 通信

#### 断点调试

- **扩展端（TypeScript）**：直接在 `src/extension.ts` 中设置断点
- **语言服务器端**：由于 `shadow.exe` 是编译后的可执行文件，无法直接断点调试。可通过 `shadow.trace.server: "verbose"` 查看通信内容，或使用 `shadow/cacheStats`、`shadow/memStats` 等自省方法诊断问题

#### 重新加载扩展

在扩展开发宿主窗口中按 `Ctrl+Shift+P` → 输入 `Developer: Reload Window` 可重新加载窗口，无需关闭重启。

### 4.5 指定 shadow.exe 路径

调试时可通过工作区设置指定 `shadow.exe` 位置：

```jsonc
// .vscode/settings.json
{
  "shadow.compilerPath": "C:/path/to/shadow-0.5/build/shadow.exe",
  "shadow.trace.server": "verbose"
}
```

或在扩展开发宿主窗口的用户设置中配置。

---

## 5. 添加新功能

### 5.1 修改扩展入口 (src/extension.ts)

扩展入口负责创建和管理 Language Client。以下是核心结构：

```typescript
import * as vscode from 'vscode';
import { LanguageClient, LanguageClientOptions, ServerOptions } from 'vscode-languageclient/node';

let client: LanguageClient | undefined;

export function activate(context: vscode.ExtensionContext) {
    // 1. 读取编译器路径配置
    const config = vscode.workspace.getConfiguration('shadow');
    let compilerPath = config.get<string>('compilerPath');

    // 2. 自动检测 shadow.exe（若未配置）
    if (!compilerPath) {
        compilerPath = autoDetectCompiler();
    }

    if (!compilerPath) {
        vscode.window.showErrorMessage(
            '未找到 Shadow 编译器 (shadow.exe)。请在设置中配置 shadow.compilerPath。'
        );
        return;
    }

    // 3. 配置语言服务器启动选项
    const serverOptions: ServerOptions = {
        command: compilerPath,
        args: ['--lsp'],
        options: {
            env: process.env
        }
    };

    // 4. 配置 Language Client 选项
    const clientOptions: LanguageClientOptions = {
        documentSelector: [{ scheme: 'file', language: 'shadow' }],
        synchronize: {
            configurationSection: 'shadow',
            fileEvents: vscode.workspace.createFileSystemWatcher('**/*.shadow')
        },
        outputChannelName: 'Shadow Language Server'
    };

    // 5. 创建并启动 Language Client
    client = new LanguageClient(
        'shadowLanguageServer',
        'Shadow Language Server',
        serverOptions,
        clientOptions
    );

    client.start();

    // 6. 注册自定义命令
    registerCommands(context);
}

export function deactivate(): Thenable<void> | undefined {
    if (!client) {
        return undefined;
    }
    return client.stop();
}
```

### 5.2 添加自定义命令

在 `extension.ts` 中注册命令：

```typescript
function registerCommands(context: vscode.ExtensionContext) {
    // SPK 打包命令
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.pack', async () => {
            const dir = await vscode.window.showOpenDialog({
                canSelectFiles: false,
                canSelectFolders: true,
                canSelectMany: false
            });
            if (!dir) return;

            const outUri = await vscode.window.showSaveDialog({
                filters: { 'Shadow Package': ['spk'] }
            });
            if (!outUri) return;

            // 调用 shadow.exe pack <dir> <out.spk>
            const terminal = vscode.window.createTerminal('Shadow Pack');
            terminal.show();
            terminal.sendText(
                `"${getCompilerPath()}" pack "${dir[0].fsPath}" "${outUri.fsPath}"`
            );
        })
    );

    // SPK 解包命令
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.unpack', async () => {
            // ... 类似实现
        })
    );

    // SPK 列表命令
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.list', async () => {
            // ... 类似实现
        })
    );
}
```

同时在 `package.json` 的 `contributes.commands` 中注册：

```jsonc
"commands": [
    { "command": "shadow.pack", "title": "Shadow: Pack", "category": "Shadow" },
    { "command": "shadow.unpack", "title": "Shadow: Unpack", "category": "Shadow" },
    { "command": "shadow.list", "title": "Shadow: List Package", "category": "Shadow" }
]
```

### 5.3 添加配置项

在 `package.json` 的 `contributes.configuration.properties` 中添加：

```jsonc
"shadow.myNewOption": {
    "type": "boolean",
    "default": true,
    "description": "新配置项的描述",
    "scope": "window"
}
```

`scope` 可选值：
- `machine` — 每台机器一个值
- `window` — 每个窗口一个值（默认）
- `resource` — 每个文件/文件夹一个值
- `language-overridable` — 可按语言覆盖

### 5.4 添加激活事件

```jsonc
"activationEvents": [
    "onLanguage:shadow",
    "onCommand:shadow.pack",
    "onCommand:shadow.unpack",
    "onCommand:shadow.list"
]
```

> **注意**：`onLanguage:shadow` 是最主要的激活事件，当用户打开 `.shadow` 文件时自动激活扩展。

---

## 6. 修改语法高亮

语法高亮通过 TextMate 语法文件实现，位于 `syntaxes/shadow.tmLanguage.json`。

### 6.1 TextMate 语法文件结构

```jsonc
{
  "$schema": "https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json",
  "name": "Shadow",
  "patterns": [
    { "include": "#keywords" },
    { "include": "#strings" },
    { "include": "#comments" },
    { "include": "#numbers" },
    { "include": "#functions" },
    { "include": "#types" }
  ],
  "repository": {
    "keywords": {
      "patterns": [
        {
          "name": "keyword.control.shadow",
          "match": "\\b(if|else|while|for|return|break|continue|match)\\b"
        },
        {
          "name": "keyword.other.shadow",
          "match": "\\b(fn|let|struct|enum|impl|trait|import|pub|extern|as|kimo)\\b"
        }
      ]
    },
    "strings": {
      "name": "string.quoted.double.shadow",
      "begin": "\"",
      "end": "\"",
      "patterns": [
        {
          "name": "constant.character.escape.shadow",
          "match": "\\\\."
        }
      ]
    },
    "comments": {
      "patterns": [
        {
          "name": "comment.line.double-slash.shadow",
          "match": "//.*$"
        },
        {
          "name": "comment.block.shadow",
          "begin": "/\\*",
          "end": "\\*/"
        }
      ]
    },
    "numbers": {
      "name": "constant.numeric.shadow",
      "match": "\\b\\d+(\\.\\d+)?\\b"
    },
    "functions": {
      "name": "entity.name.function.shadow",
      "match": "\\b([a-zA-Z_][a-zA-Z0-9_]*)\\s*(?=\\()"
    },
    "types": {
      "name": "entity.name.type.shadow",
      "match": "\\b(int|float|double|long|char|short|void|string|bool|any)\\b"
    }
  },
  "scopeName": "source.shadow"
}
```

### 6.2 TextMate scope 命名约定

VSCode 使用 TextMate scope 名称映射到主题颜色。常用 scope：

| Scope | 对应颜色类别 | 示例 |
|-------|-------------|------|
| `keyword.control` | 控制流关键字 | if, else, while, for, return |
| `keyword.other` | 声明关键字 | fn, let, struct, enum, impl |
| `storage.type` | 类型修饰符 | int, float, string |
| `entity.name.function` | 函数名 | add, main |
| `entity.name.type` | 类型名 | Point, Color |
| `entity.name.enum` | 枚举名 | Color |
| `variable` | 变量 | x, y, p1 |
| `variable.parameter` | 参数 | a, b |
| `constant.numeric` | 数字 | 42, 3.14 |
| `constant.language` | 语言常量 | true, false, null |
| `string` | 字符串 | "hello" |
| `comment` | 注释 | // comment |
| `punctuation` | 标点 | { } ( ) ; , |

### 6.3 添加新语法规则

例如，添加对 `@attribute` 注解的支持：

```jsonc
"annotations": {
    "patterns": [
        {
            "name": "meta.annotation.shadow",
            "match": "(@)([a-zA-Z_][a-zA-Z0-9_]*)",
            "captures": {
                "1": { "name": "punctuation.definition.annotation.shadow" },
                "2": { "name": "entity.name.annotation.shadow" }
            }
        }
    ]
}
```

然后在顶层 `patterns` 中添加 `{ "include": "#annotations" }`。

### 6.4 测试语法高亮

1. 修改 `syntaxes/shadow.tmLanguage.json`
2. 在扩展开发宿主窗口中打开一个 `.shadow` 文件
3. 按 `Ctrl+Shift+P` → `Developer: Inspect Editor Tokens and Scopes`
4. 将鼠标悬停在代码上，查看当前的 scope 和应用的主题颜色

---

## 7. 添加代码片段

代码片段定义在 `snippets/shadow.json` 中。

### 7.1 代码片段格式

```jsonc
{
  "Function Definition": {
    "prefix": "fn",
    "body": [
      "fn ${1:name}(${2:params}) -> ${3:ret} {",
      "\t${4:/* body */}",
      "\treturn ${5:0};",
      "}"
    ],
    "description": "函数定义"
  },
  "Struct Definition": {
    "prefix": "struct",
    "body": [
      "struct ${1:Name} {",
      "\t${2:field}: ${3:type},",
      "}"
    ],
    "description": "结构体定义"
  },
  "Enum Definition": {
    "prefix": "enum",
    "body": [
      "enum ${1:Name} {",
      "\t${2:Variant1},",
      "\t${3:Variant2},",
      "}"
    ],
    "description": "枚举定义"
  },
  "Impl Block": {
    "prefix": "impl",
    "body": [
      "impl ${1:Type} {",
      "\tfn ${2:method}(${3:self}) -> ${4:ret} {",
      "\t\t${5:/* body */}",
      "\t}",
      "}"
    ],
    "description": "实现块"
  },
  "Main Function": {
    "prefix": "main",
    "body": [
      "fn main() -> int {",
      "\t${1:/* body */}",
      "\treturn 0;",
      "}"
    ],
    "description": "入口函数"
  },
  "Let Statement": {
    "prefix": "let",
    "body": "let ${1:name}: ${2:type} = ${3:value};",
    "description": "变量声明"
  },
  "Print Line": {
    "prefix": "println",
    "body": "println(${1:\"${2:text}\"});",
    "description": "打印输出"
  },
  "Match Expression": {
    "prefix": "match",
    "body": [
      "match ${1:expr} {",
      "\t${2:pattern} => {",
      "\t\t${3:/* body */}",
      "\t}",
      "\t_ => {",
      "\t\t${4:/* default */}",
      "\t}",
      "}"
    ],
    "description": "匹配表达式"
  }
}
```

### 7.2 代码片段语法

| 语法 | 说明 |
|------|------|
| `${1:placeholder}` | 带占位符的 tab stop，按 Tab 跳转 |
| `$0` | 最终光标位置 |
| `${1|opt1,opt2,opt3|}` | 带选择的占位符 |
| `$CURRENT_LINE` | 当前行号 |
| `$TM_FILENAME` | 当前文件名 |
| `/* body */` | 普通文本 |

### 7.3 测试代码片段

1. 修改 `snippets/shadow.json`
2. 在扩展开发宿主窗口中打开一个 `.shadow` 文件
3. 输入前缀（如 `fn`、`struct`）并按 Tab
4. 使用 Tab / Shift+Tab 在占位符之间跳转

---

## 8. 测试指南

### 8.1 扩展端测试

扩展端（TypeScript）的测试使用 VSCode 的测试 API：

```bash
# 运行测试
npm test
```

测试配置（`package.json`）：

```jsonc
{
  "scripts": {
    "test": "node ./test/runTest.js"
  }
}
```

测试运行器示例（`test/runTest.js`）：

```javascript
const path = require('path');
const { runTests } = require('@vscode/test-electron');

async function main() {
    try {
        await runTests({
            vscodeExecutablePath: undefined, // 自动下载
            extensionDevelopmentPath: path.resolve(__dirname, '../'),
            extensionTestsPath: path.resolve(__dirname, './suite/index'),
            launchArgs: ['--disable-extensions']
        });
    } catch (err) {
        console.error('Failed to run tests:', err);
        process.exit(1);
    }
}

main();
```

### 8.2 语言服务器测试

语言服务器（`shadow.exe --lsp`）的测试使用 Python 脚本通过 stdio 与 LSP 服务器交互：

```bash
# 运行 LSP 测试套件
cd shadow-0.5
python test/test_lsp.py
```

测试覆盖的场景：

| 测试套件 | 说明 |
|----------|------|
| `scenario_basic` | 基础 LSP 功能（initialize/hover/completion/definition） |
| `scenario_incremental` | 增量同步（didChange range 补丁） |
| `scenario_longlived` | 长驻会话稳定性（200+ 轮编辑） |
| `scenario_p0_p2` | P0-P2 阶段功能 |
| `scenario_quality_p3` | 质量改进 + P3 功能 |
| `scenario_p5` | P5 阶段功能 |
| `scenario_p5_extended` | P5 扩展功能（documentColor/onTypeFormatting/applyEdit） |
| `scenario_p6` | P6 阶段功能（pull diagnostic/delta/inlineValue/inlineCompletion） |
| `scenario_p7` | P7 阶段功能（colorPresentation/resolve/linkedEditingRange） |
| `scenario_p8` | P8 阶段功能（snippet/hover 多行/signatureHelp 文档） |
| `scenario_p9` | P9 阶段功能（结构体字面量补全/跨文件搜索） |
| `scenario_p10` | P10 阶段功能（LRU/configuration/多文件诊断/文件监听） |
| `scenario_p11` | P11 阶段功能（typeHierarchy/delta/跨文件补全/rename） |

### 8.3 手动测试清单

开发新功能后，建议进行以下手动测试：

1. **打开文件**：打开 `.shadow` 文件，确认扩展激活、语言服务器启动
2. **语法高亮**：确认关键字、字符串、注释、数字正确着色
3. **代码补全**：输入函数名前缀，按 Ctrl+Space，确认补全列表
4. **悬停提示**：鼠标悬停在函数名上，确认显示签名和文档
5. **跳转定义**：F12 跳转到函数定义
6. **查找引用**：Shift+F12 查看引用列表
7. **重命名**：F2 重命名符号，确认跨文件更新
8. **诊断**：输入错误代码，确认错误波浪线
9. **格式化**：Shift+Alt+F 格式化文档
10. **大纲视图**：Ctrl+Shift+O 查看文档符号
11. **工作区符号**：Ctrl+T 搜索工作区符号
12. **GC 稳定性**：连续编辑 200+ 次，确认无崩溃

---

## 9. 打包指南

### 9.1 安装 vsce

```bash
npm install -g @vscode/vsce
```

### 9.2 准备打包

确保以下文件正确配置：

**package.json** — 检查必填字段：
```jsonc
{
  "name": "shadow-vscode",
  "version": "0.3.0",
  "publisher": "shadow-lang",
  "engines": { "vscode": "^1.75.0" },
  "repository": {
    "type": "git",
    "url": "https://github.com/shadow-lang/shadow-vscode.git"
  },
  "license": "MIT",
  "main": "./dist/extension.js"
}
```

**.vscodeignore** — 排除不需要打包的文件：
```
.vscode/**
src/**
node_modules/**
tsconfig.json
esbuild.js
**/*.map
**/*.ts
test/**
docs/**
images/**
.gitignore
```

**README.md** — 必须存在（VSCode Marketplace 要求）
**LICENSE** — 必须存在
**CHANGELOG.md** — 推荐存在

### 9.3 执行打包

```bash
# 编译
npm run compile

# 打包为 .vsix
vsce package

# 输出: shadow-vscode-0.3.0.vsix
```

### 9.4 验证打包

```bash
# 安装打包后的扩展
code --install-shadow shadow-vscode-0.3.0.vsix

# 启动 VSCode，打开 .shadow 文件验证功能
```

### 9.5 预发布版本

```bash
# 打包预发布版本（版本号加 -pre 后缀）
vsce package --pre-release

# 输出: shadow-vscode-0.3.0-pre.vsix
```

---

## 10. 发布指南

### 10.1 创建发布者账号

1. 访问 [VSCode Marketplace Publisher 管理](https://marketplace.visualstudio.com/manage)
2. 使用 Microsoft 账号登录
3. 创建发布者（Publisher），名称与 `package.json` 中的 `publisher` 字段一致

### 10.2 获取 Personal Access Token (PAT)

1. 访问 [Azure DevOps](https://dev.azure.com/)
2. 创建组织（若没有）
3. 进入 User Settings → Personal Access Tokens
4. 创建新 PAT：
   - Scopes: 选择 "Custom defined" → Marketplace → Manage
   - 过期时间：根据需要设置
5. 复制 PAT（仅显示一次）

### 10.3 登录发布者

```bash
vsce login <publisher-name>
# 输入 PAT
```

### 10.4 发布

```bash
# 发布当前版本
vsce publish

# 发布预发布版本
vsce publish --pre-release

# 发布特定版本
vsce publish 0.3.0

# 发布并递增版本号
vsce publish minor   # 0.3.0 → 0.4.0
vsce publish patch   # 0.3.0 → 0.3.1
```

### 10.5 发布检查清单

发布前确认：

- [ ] `package.json` 版本号已更新
- [ ] `CHANGELOG.md` 已添加新版本变更记录
- [ ] `npm run compile` 编译成功
- [ ] `vsce package` 打包成功
- [ ] 在干净的 VSCode 中安装 `.vsix` 验证功能
- [ ] `README.md` 内容准确、截图最新
- [ ] `repository.url` 指向正确的仓库地址
- [ ] `license` 字段正确
- [ ] `engines.vscode` 版本兼容性已验证

### 10.6 取消发布

> **注意**：VSCode Marketplace 不允许删除已发布的扩展，但可以取消发布。

```bash
# 取消发布（需在发布后 24 小时内）
vsce unpublish <publisher>.<extension-name>
```

### 10.7 CI/CD 自动发布（可选）

可在 GitHub Actions 中配置自动发布：

```yaml
# .github/workflows/publish.yml
name: Publish Extension

on:
  release:
    types: [created]

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm install
      - run: npm run compile
      - run: vsce publish -p ${{ secrets.VSCE_PAT }}
```

将 PAT 存储在 GitHub 仓库的 Secrets 中（名称为 `VSCE_PAT`）。

---

## 附录：常见问题

### Q: 修改扩展代码后不生效？

A: 在扩展开发宿主窗口中按 `Ctrl+Shift+P` → `Developer: Reload Window` 重新加载。若修改了 `package.json` 的 `contributes` 部分，需要完全关闭并重新启动调试。

### Q: 语言服务器未启动？

A: 检查以下内容：
1. `shadow.compilerPath` 配置是否指向正确的 `shadow.exe` 路径
2. `shadow.exe` 是否支持 `--lsp` 标志（运行 `shadow.exe --lsp` 应等待输入）
3. 查看输出面板中 "Shadow Language Server" 频道的错误信息
4. 设置 `shadow.trace.server: "verbose"` 查看通信日志

### Q: 语法高亮不正确？

A: 使用 `Developer: Inspect Editor Tokens and Scopes` 命令检查 scope 是否正确匹配。注意 TextMate 语法文件的 `patterns` 顺序会影响匹配优先级。

### Q: 如何调试语言服务器的行为？

A: 由于 `shadow.exe` 是编译后的可执行文件，无法断点调试。可使用以下方法：
1. 设置 `shadow.trace.server: "verbose"` 查看完整 JSON-RPC 通信
2. 使用 `shadow/cacheStats` 和 `shadow/memStats` 自省方法查询服务器内部状态
3. 使用 `shadow/triggerRefresh` 手动触发刷新通知
4. 使用 `shadow/testProgress`、`shadow/testShowDocument`、`shadow/testTelemetry` 测试特定功能
