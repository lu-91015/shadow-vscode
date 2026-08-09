# Shadow 语言 VSCode 扩展

> 为 Shadow 编程语言提供全功能语言服务的 VSCode 扩展，基于 LSP（Language Server Protocol）3.17 协议实现。

## 项目简介

Shadow 是一门静态类型系统编程语言，其编译管线为 **Source → Lexer → Parser → TypeChecker → HIR → MIR → LLVM Module**，全部用 Shadow 语言自身书写，外部仅保留 LLVM 后端（LLVM-C API）和 C ABI 原语。

本扩展是 Shadow 语言的官方 VSCode 集成，通过 **Language Client + LSP Server** 架构，将 `shadow.exe --lsp` 编译器内置的语言服务器与 VSCode 编辑器无缝连接，提供涵盖语法高亮、代码补全、悬停提示、跳转定义、查找引用、重命名、代码格式化、诊断、语义着色、类型层次、调用层次等 **55+ 项 LSP 方法** 的全方位智能编辑体验。

## 功能概览

### 编辑体验

| 功能类别 | 说明 |
|----------|------|
| 语法高亮 | 基于 TextMate 语法的完整 `.shadow` 文件语法着色 |
| 代码补全 | 函数 / 结构体 / 枚举 / 关键字 / 类型 / 成员补全 / 跨文件补全 / 代码片段 |
| 悬停提示 | Markdown 格式的函数签名、结构体/枚举定义、文档注释展示 |
| 签名帮助 | 函数参数提示，高亮当前正在输入的参数 |
| 内联提示 | 变量类型推断的内联显示 |
| 内联补全 | 基于上下文的灰色预览补全（Copilot 风格） |

### 导航与跳转

| 功能类别 | 说明 |
|----------|------|
| 跳转定义 | 跳转到函数 / 变量 / 结构体字段 / 枚举变体的定义位置 |
| 跳转声明 | 区分 import 符号的声明位置 |
| 类型定义 | 跳转到变量的类型定义 |
| 实现跳转 | 跳转到 trait 的实现块 |
| 查找引用 | 跨文件查找所有引用 |
| 文档符号 | 当前文件的大纲视图 |
| 工作区符号 | 跨文件符号搜索 |
| 折叠范围 | 基于语法结构的代码折叠 |
| 选区扩展 | 语义化的逐层选区扩大 |
| 文档链接 | import 路径可点击跳转 |
| 文档高亮 | 同一符号的高亮标记 |

### 代码重构与分析

| 功能类别 | 说明 |
|----------|------|
| 重命名 | 跨文件符号重命名（含关键字拦截） |
| 代码操作 | 快速修复：缺 return、缺括号、未定义变量声明、类型转换 |
| 代码透镜 | 函数引用计数显示 |
| 代码格式化 | 全文格式化 / 范围格式化 / 输入时格式化 |
| 诊断 | 推送式（push）+ 拉取式（pull）双重诊断 |
| 语义着色 | 完整 / 范围 / 增量语义 Token |
| 类型层次 | 查看类型的父 trait 和子实现 |
| 调用层次 | 查看函数的调用者和被调用者 |
| 联动编辑 | 同名标识符的同步编辑 |
| 颜色预览 | `#RGB` / `#RRGGBB` / `#RRGGBBAA` 颜色字面量预览 |

### 工作区与包管理

| 功能类别 | 说明 |
|----------|------|
| 文件操作 | 创建 / 重命名 / 删除文件的生命周期感知 |
| 文件监听 | 原生 `ReadDirectoryChangesW` 后台线程实时监控 |
| 工作区文件夹 | 多根工作区支持 |
| 配置同步 | 编辑器配置变更实时同步到语言服务器 |
| SPK 包管理 | `.spk` 包的打包 / 解包 / 列表命令 |
| 进度报告 | 长时间操作的工作进度展示 |

## 安装指南

### 前置条件

1. **VSCode** 1.75.0 或更高版本
2. **Node.js** 18.0.0 或更高版本（仅开发时需要）
3. **shadow.exe 编译器** — 已构建的 Shadow 编译器可执行文件

### 方式一：从 .vsix 安装

```bash
# 通过命令行安装
code --install-shadow shadow-vscode-0.5.0.vsix

# 或在 VSCode 中：
# 1. 打开扩展面板（Ctrl+Shift+X）
# 2. 点击右上角 "..." → "从 VSIX 安装"
# 3. 选择 .vsix 文件
```

### 方式二：从源码构建安装

```bash
# 克隆仓库
git clone <repository-url>
cd shadow-vscode

# 安装依赖
npm install

# 编译
npm run compile

# 打包为 .vsix
npx vsce package

# 安装
code --install-shadow shadow-vscode-0.5.0.vsix
```

### 配置编译器路径

安装后，需指定 `shadow.exe` 的位置。扩展按以下优先级自动检测（不硬编码固定安装路径）：

1. **环境变量 `SHADOW_COMPILER`** — `shadow.exe` 的完整路径（最高优先级）
2. **环境变量 `SHADOW_HOME`** — shadow 安装根目录，自动定位 `build/shadow.exe` / `bin/shadow`
3. 设置项 `shadow.compilerPath`（打开 VSCode 设置 `Ctrl+,` 搜索后填入）
4. 扩展同级目录的 `shadow-0.5/build/shadow.exe`（开发环境）
5. 工作区内的 `shadow.exe` / `shadow-0.5/build/shadow.exe`
6. 系统 `PATH` 中的 `shadow.exe`

推荐使用环境变量（团队/多机一致）：

```bash
# Windows (PowerShell)
$env:SHADOW_COMPILER = "D:\shadow\shadow-0.5\build\shadow.exe"

# Linux/macOS
export SHADOW_COMPILER=/opt/shadow/bin/shadow
```

## 使用说明

### 基本使用

1. **打开 Shadow 文件**：打开任意 `.shadow` 文件，扩展将自动激活并启动语言服务器。
2. **开始编码**：输入代码时，自动补全、语法高亮、错误诊断将实时生效。
3. **查看大纲**：在资源管理器面板或通过 `Ctrl+Shift+O` 查看当前文件的符号大纲。
4. **全局搜索符号**：通过 `Ctrl+T` 搜索工作区中所有 Shadow 符号。

### 常用快捷操作

| 操作 | 快捷键 | 说明 |
|------|--------|------|
| 跳转定义 | `F12` | 跳转到光标处符号的定义 |
| 查看定义 | `Alt+F12` | 浮窗预览定义 |
| 查找引用 | `Shift+F12` | 查看所有引用位置 |
| 重命名符号 | `F2` | 跨文件重命名 |
| 格式化文档 | `Shift+Alt+F` | 格式化当前文件 |
| 格式化选中 | `Ctrl+K Ctrl+F` | 格式化选中范围 |
| 代码操作 | `Ctrl+.` | 查看快速修复建议 |
| 触发补全 | `Ctrl+Space` | 手动触发代码补全 |
| 触发签名 | `Ctrl+Shift+Space` | 显示函数参数提示 |

### Shadow 语言快速示例

```shadow
// 结构体定义
struct Point {
    x: int,
    y: int,
}

// 函数定义
fn add(a: int, b: int) -> int {
    return a + b;
}

// 方法实现
impl Point {
    fn distance(self, other: Point) -> float {
        let dx = self.x - other.x;
        let dy = self.y - other.y;
        return sqrt(dx * dx + dy * dy);
    }
}

// 枚举定义
enum Color {
    Red,
    Green,
    Blue,
}

// 入口函数
fn main() -> int {
    let p1 = Point { x: 0, y: 0 };
    let p2 = Point { x: 3, y: 4 };
    let dist = p1.distance(p2);
    println("distance: " + to_string(dist));
    return 0;
}
```

### SPK 包管理

扩展集成了 Shadow 的 `.spk` 包管理功能，可通过命令面板（`Ctrl+Shift+P`）使用：

- **Shadow: Pack** — 将目录打包为 `.spk` 包
- **Shadow: Unpack** — 将 `.spk` 包解包到目录
- **Shadow: List Package** — 列出 `.spk` 包内文件

对应的命令行用法：

```bash
shadow.exe pack <dir> <out.spk>      # 将目录打包为 .spk
shadow.exe unpack <pkg.spk> <dir>    # 将 .spk 解包到目录
shadow.exe list <pkg.spk>            # 列出 .spk 包内文件
```

### 语言服务器日志

若需调试语言服务器，可设置日志级别：

1. 打开设置，搜索 `shadow.trace.server`
2. 选择日志级别：
   - `off` — 关闭日志（默认）
   - `messages` — 记录请求/响应方法名
   - `verbose` — 记录完整请求/响应内容

日志输出在 VSCode 的 "Shadow Language Server" 输出面板中查看（`Ctrl+Shift+U` → 选择 "Shadow Language Server"）。

## 截图

> 以下为功能截图占位符，实际截图请替换为真实使用场景。

![代码补全](images/completion.png)
*代码补全：函数签名提示与片段补全*

![悬停提示](images/hover.png)
*悬停提示：Markdown 格式的函数签名与文档*

![诊断](images/diagnostics.png)
*错误诊断：实时语法与类型检查*

![语义着色](images/semantic-tokens.png)
*语义着色：基于编译器分析的精确着色*

![类型层次](images/type-hierarchy.png)
*类型层次：查看 trait 继承关系*

## 项目结构

```
shadow-vscode/
├── .vscode/                  # VSCode 调试与任务配置
│   ├── launch.json           # 调试配置（F5 启动扩展宿主）
│   ├── tasks.json            # 构建任务
│   └── settings.json         # 工作区设置
├── src/                      # 扩展源代码（TypeScript）
│   └── extension.ts          # 扩展入口，Language Client 启动逻辑
├── syntaxes/                 # TextMate 语法文件
│   └── shadow.tmLanguage.json  # Shadow 语言语法定义
├── snippets/                 # 代码片段
│   └── shadow.json           # Shadow 代码片段定义
├── language-configuration.json  # 语言配置（括号匹配、注释等）
├── package.json              # 扩展清单（贡献点、配置、激活事件）
├── tsconfig.json             # TypeScript 配置
├── esbuild.js                # 构建脚本
├── images/                   # 文档截图
└── docs/                     # 项目文档
    ├── ARCHITECTURE.md       # 架构设计文档
    ├── DEVELOPMENT.md        # 开发指南
    ├── LSP_INTERFACE.md      # LSP 接口文档
    ├── FEATURES.md           # 功能清单
    └── CONFIGURATION.md      # 配置说明
```

## 技术架构

本扩展采用标准的 **Language Client + Language Server** 架构：

```
VSCode 编辑器
    ↕ (VSCode Language Client API)
Language Client (TypeScript, 扩展进程内)
    ↕ (JSON-RPC over stdio)
shadow.exe --lsp (Shadow 语言服务器, 独立进程)
    ↕ (内部编译管线)
Lexer → Parser → TypeChecker → HIR → MIR
```

- **Language Client**：运行在扩展宿主进程中，负责将 VSCode 的编辑事件转换为 LSP 协议消息发送给语言服务器，并将服务器的响应映射回 VSCode 的 UI 展示。
- **Language Server**：由 `shadow.exe --lsp` 启动的独立进程，通过 stdin/stdout 收发 JSON-RPC 消息，内部调用 Shadow 编译器的完整管线（词法分析 → 语法分析 → 类型检查）提供语言智能功能。

详细架构设计请参阅 [架构设计文档](docs/ARCHITECTURE.md)。

## 开发

请参阅 [开发指南](docs/DEVELOPMENT.md)。

## 许可证

本项目采用 **MIT License**。

```
MIT License

Copyright (c) 2026 Shadow Language Project

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
