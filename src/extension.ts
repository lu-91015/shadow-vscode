/**
 * extension.ts — Shadow VSCode 扩展入口
 *
 * 本模块是扩展的激活入口，负责：
 * 1. 自动检测 shadow.exe 编译器路径
 * 2. 创建并启动 LanguageClient（通过 stdio 与 shadow.exe --lsp 通信）
 * 3. 注册命令（显示输出、重启服务器、SPK 包管理）
 * 4. 管理状态栏指示器和输出通道
 *
 * 架构概览：
 *   VSCode 编辑器 <---> Language Client (本模块) <---> shadow.exe --lsp (stdio)
 *
 * @module extension
 */

import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as cp from 'child_process';
import {
    LanguageClient,
    LanguageClientOptions,
    ServerOptions,
    TransportKind,
    Trace,
} from 'vscode-languageclient/node';
import { packSpk, unpackSpk, listSpk } from './spk';

// ============================================================================
// 模块级变量
// ============================================================================

/** 语言客户端实例（模块级单例，供 deactivate 和 restart 使用） */
let client: LanguageClient | undefined;

/** 输出通道（用于记录扩展日志） */
let outputChannel: vscode.OutputChannel | undefined;

/** 状态栏项（显示语言服务器连接状态） */
let statusBarItem: vscode.StatusBarItem | undefined;

// ============================================================================
// 内置/本文件函数文档（免 LSP 解析的即时 hover）
// ============================================================================

interface BuiltinDoc {
    kind: string;
    signature: string;
    doc: string;
}

/** 静态内置函数文档（来自 data/builtin-docs.json，由 scripts/gen-builtin-docs.mjs 生成） */
let builtinDocs: { [name: string]: BuiltinDoc } = {};

/** 激活时加载内置函数文档索引一次 */
function loadBuiltinDocs(extensionPath: string): void {
    try {
        const p = path.join(extensionPath, 'data', 'builtin-docs.json');
        builtinDocs = JSON.parse(fs.readFileSync(p, 'utf8'));
        outputChannel?.appendLine(`[信息] 已加载内置函数文档 ${Object.keys(builtinDocs).length} 条。`);
    } catch (e) {
        outputChannel?.appendLine(`[警告] 加载内置函数文档失败: ${e}`);
        builtinDocs = {};
    }
}

/** 取光标处的 Shadow 标识符 */
function shadowWordAt(document: vscode.TextDocument, position: vscode.Position): string | undefined {
    const range = document.getWordRangeAtPosition(position, /[A-Za-z_][A-Za-z0-9_]*/);
    return range ? document.getText(range) : undefined;
}

/** 在当前文档中查找某名字的定义及其上方 // 注释块（纯文本扫描，不触发编译） */
function findLocalDoc(text: string, word: string): BuiltinDoc | undefined {
    const lines = text.split('\n');
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('^\\s*(?:pub\\s+)?(?:kimo|let|const|struct|enum|trait|type)\\s+' + escaped + '\\b');
    for (let i = 0; i < lines.length; i++) {
        if (!re.test(lines[i])) { continue; }
        const docLines: string[] = [];
        let j = i - 1;
        while (j >= 0) {
            const t = lines[j].trim();
            if (t.startsWith('//')) { docLines.unshift(t.replace(/^\/\/\s?/, '')); j--; continue; }
            break;
        }
        const sig = lines[i].trim().replace(/\s*\{\s*$/, '').replace(/;\s*$/, '');
        let kind = 'function';
        if (/^\s*(?:pub\s+)?(?:let|const)\b/.test(lines[i])) { kind = 'variable'; }
        else if (/^\s*(?:pub\s+)?struct\b/.test(lines[i])) { kind = 'struct'; }
        else if (/^\s*(?:pub\s+)?enum\b/.test(lines[i])) { kind = 'enum'; }
        else if (/^\s*(?:pub\s+)?trait\b/.test(lines[i])) { kind = 'trait'; }
        else if (/^\s*(?:pub\s+)?type\b/.test(lines[i])) { kind = 'type'; }
        return { kind, signature: sig, doc: docLines.join('\n') };
    }
    return undefined;
}

/** 用签名 + 文档构造一个 Markdown hover */
function makeHover(doc: BuiltinDoc): vscode.Hover {
    const md = new vscode.MarkdownString();
    md.appendCodeblock(doc.signature, 'shadow');
    if (doc.doc) { md.appendMarkdown('\n\n' + doc.doc); }
    return new vscode.Hover(md);
}

// ============================================================================
// shadow.exe 路径自动检测
// ============================================================================

/**
 * 自动检测 shadow.exe 编译器路径
 *
 * 检测顺序（优先级从高到低）：
 * 1. 环境变量 SHADOW_COMPILER（shadow.exe 完整路径）
 * 2. 环境变量 SHADOW_HOME（shadow 安装根目录，自动拼 build/shadow.exe 或 bin/shadow）
 * 3. 用户配置的 shadow.compilerPath
 * 4. 扩展同级目录下的 shadow-0.5/build/shadow.exe（开发环境）
 * 5. 各工作区文件夹下的 shadow.exe / shadow-0.5/build/shadow.exe
 * 6. 系统 PATH 环境变量中的 shadow.exe / shadow
 *
 * 不硬编码任何固定安装路径（用户要求：对 shadow 的依赖一律走环境变量）。
 *
 * @param context — 扩展上下文，用于获取扩展安装路径
 * @returns 检测到的 shadow.exe 路径，未找到则返回 undefined
 */
function detectCompilerPath(context: vscode.ExtensionContext): string | undefined {
    const config = vscode.workspace.getConfiguration('shadow');

    // 1. 环境变量 SHADOW_COMPILER：直接指定 shadow.exe 完整路径
    const envCompiler = process.env['SHADOW_COMPILER'];
    if (envCompiler && envCompiler.trim().length > 0) {
        const resolved = resolvePath(envCompiler.trim());
        if (resolved && fs.existsSync(resolved)) {
            outputChannel?.appendLine(`[信息] 使用环境变量 SHADOW_COMPILER: ${resolved}`);
            return resolved;
        }
        outputChannel?.appendLine(`[警告] SHADOW_COMPILER 指向的文件不存在: ${envCompiler}`);
    }

    // 2. 环境变量 SHADOW_HOME：shadow 安装根目录，自动定位可执行文件
    const envHome = process.env['SHADOW_HOME'];
    if (envHome && envHome.trim().length > 0) {
        const homeDir = envHome.trim();
        for (const rel of ['build\\shadow.exe', 'bin\\shadow.exe', 'shadow.exe', 'build/shadow.exe', 'bin/shadow']) {
            const cand = path.join(homeDir, rel);
            if (fs.existsSync(cand)) {
                outputChannel?.appendLine(`[信息] 使用环境变量 SHADOW_HOME: ${cand}`);
                return cand;
            }
        }
        outputChannel?.appendLine(`[警告] SHADOW_HOME 下未找到 shadow 可执行文件: ${homeDir}`);
    }

    // 3. 用户配置的 shadow.compilerPath
    const configuredPath = config.get<string>('compilerPath');
    if (configuredPath && configuredPath.trim().length > 0) {
        const resolved = resolvePath(configuredPath);
        if (resolved && fs.existsSync(resolved)) {
            return resolved;
        }
        // 用户配置了路径但文件不存在，输出警告
        outputChannel?.appendLine(`[警告] 配置的编译器路径不存在: ${configuredPath}`);
    }

    // 4. 检查扩展同级目录下的 shadow-0.5/build/shadow.exe（开发环境）
    const extensionDir = context.extensionPath;
    const devPath = path.join(extensionDir, '..', 'shadow-0.5', 'build', 'shadow.exe');
    if (fs.existsSync(devPath)) {
        return devPath;
    }

    // 5. 检查各工作区文件夹
    if (vscode.workspace.workspaceFolders) {
        for (const folder of vscode.workspace.workspaceFolders) {
            const folderPath = folder.uri.fsPath;

            // 工作区根目录下的 shadow.exe
            const directPath = path.join(folderPath, 'shadow.exe');
            if (fs.existsSync(directPath)) {
                return directPath;
            }

            // 工作区下的 shadow-0.5/shadow.exe
            const shadowSubPath = path.join(folderPath, 'shadow-0.5', 'shadow.exe');
            if (fs.existsSync(shadowSubPath)) {
                return shadowSubPath;
            }

            // 工作区下的 shadow-0.5/build/shadow.exe
            const buildPath = path.join(folderPath, 'shadow-0.5', 'build', 'shadow.exe');
            if (fs.existsSync(buildPath)) {
                return buildPath;
            }
        }
    }

    // 6. 检查系统 PATH 中的 shadow.exe
    const systemPath = findInSystemPath('shadow.exe') || findInSystemPath('shadow');
    if (systemPath) {
        return systemPath;
    }

    return undefined;
}

/**
 * 解析路径中的变量和相对路径
 *
 * 支持 ${workspaceFolder} 变量和相对路径（相对于第一个工作区文件夹）
 *
 * @param inputPath — 输入路径
 * @returns 解析后的绝对路径
 */
function resolvePath(inputPath: string): string | undefined {
    let resolved = inputPath.trim();

    // 替换 ${workspaceFolder} 变量
    if (resolved.includes('${workspaceFolder}')) {
        if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
            const wsPath = vscode.workspace.workspaceFolders[0].uri.fsPath;
            resolved = resolved.replace(/\$\{workspaceFolder\}/g, wsPath);
        } else {
            return undefined;
        }
    }

    // 如果是相对路径，相对于第一个工作区文件夹解析
    if (!path.isAbsolute(resolved)) {
        if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
            const wsPath = vscode.workspace.workspaceFolders[0].uri.fsPath;
            resolved = path.resolve(wsPath, resolved);
        } else {
            resolved = path.resolve(resolved);
        }
    }

    return resolved;
}

/**
 * 在系统 PATH 环境变量中查找可执行文件
 *
 * @param executable — 可执行文件名
 * @returns 找到的完整路径，未找到则返回 undefined
 */
function findInSystemPath(executable: string): string | undefined {
    try {
        // 使用 where（Windows）或 which（Unix）查找
        const command = process.platform === 'win32' ? 'where' : 'which';
        const result = cp.execSync(`${command} ${executable}`, {
            encoding: 'utf8',
            timeout: 5000,
            windowsHide: true,
        });
        const foundPath = result.trim().split(/\r?\n/)[0];
        if (foundPath && fs.existsSync(foundPath)) {
            return foundPath;
        }
    } catch {
        // 命令执行失败（未找到），静默忽略
    }
    return undefined;
}

// ============================================================================
// LanguageClient 创建与启动
// ============================================================================

/**
 * 创建 LanguageClient 实例
 *
 * 配置 shadow.exe --lsp 作为语言服务器，通过 stdio 进行 JSON-RPC 通信。
 *
 * @param compilerPath — shadow.exe 可执行文件路径
 * @returns LanguageClient 实例
 */
function createLanguageClient(compilerPath: string): LanguageClient {
    // 服务器启动选项：shadow.exe --lsp，使用 stdio 传输
    const serverOptions: ServerOptions = {
        run: {
            command: compilerPath,
            args: ['--lsp'],
            transport: TransportKind.stdio,
        },
        debug: {
            command: compilerPath,
            args: ['--lsp'],
            transport: TransportKind.stdio,
        },
    };

    // 客户端选项
    const clientOptions: LanguageClientOptions = {
        // 文档选择器：仅处理 file 协议的 shadow 语言文件
        documentSelector: [
            { scheme: 'file', language: 'shadow' },
        ],
        // 诊断集合名称
        diagnosticCollectionName: 'shadow',
        // 同步配置段：当 shadow.* 配置变更时通知服务器
        synchronize: {
            configurationSection: 'shadow',
            // 监听 .shadow 文件变更（外部编辑/git pull 等），发送 workspace/didChangeWatchedFiles
            fileEvents: vscode.workspace.createFileSystemWatcher('**/*.shadow'),
        },
        // 输出通道（用于 trace 日志）
        outputChannel: outputChannel,
        // 中间件：接管 hover —— 内置/本文件函数即时返回，其余回退服务器
        // （避免每个 hover 都触发一次整编译器全量编译，main.shadow 自举场景可达数百秒）
        middleware: {
            provideHover(document, position, token, next) {
                const word = shadowWordAt(document, position);
                if (word) {
                    const bi = builtinDocs[word];
                    if (bi && bi.signature) {
                        outputChannel?.appendLine(`[hover] ${word} -> builtin (instant)`);
                        return makeHover(bi);
                    }
                    const local = findLocalDoc(document.getText(), word);
                    if (local) {
                        outputChannel?.appendLine(`[hover] ${word} -> local doc (instant)`);
                        return makeHover(local);
                    }
                    outputChannel?.appendLine(`[hover] ${word} -> next(server)`);
                }
                return next(document, position, token);
            },
        },
    };

    // 创建 LanguageClient
    const languageClient = new LanguageClient(
        'shadow',
        'Shadow Language Server',
        serverOptions,
        clientOptions
    );

    return languageClient;
}

/**
 * 启动语言客户端并更新状态栏
 *
 * @param languageClient — LanguageClient 实例
 */
async function startClient(languageClient: LanguageClient): Promise<void> {
    updateStatusBar('$(sync~spin) Shadow: 正在启动...');

    try {
        await languageClient.start();
        updateStatusBar('$(check) Shadow: 已连接');

        // 监听服务器状态变化
        languageClient.onDidChangeState((event) => {
            if (event.newState === 1 /* Running */) {
                updateStatusBar('$(check) Shadow: 已连接');
            } else if (event.newState === 2 /* Stopped */) {
                updateStatusBar('$(error) Shadow: 已断开');
            }
        });
    } catch (err) {
        updateStatusBar('$(error) Shadow: 启动失败');
        outputChannel?.appendLine(`[错误] 语言服务器启动失败: ${err}`);
        vscode.window.showErrorMessage(
            `Shadow 语言服务器启动失败: ${err}. 请检查 shadow.compilerPath 配置。`
        );
    }

    // 应用 trace 配置
    applyTraceSetting();
}

/**
 * 应用 trace.server 配置
 *
 * 读取 shadow.trace.server 配置项，设置语言客户端的日志级别。
 */
function applyTraceSetting(): void {
    if (!client) {
        return;
    }
    const config = vscode.workspace.getConfiguration('shadow');
    const traceValue = config.get<string>('trace.server', 'off');
    switch (traceValue) {
        case 'verbose':
            client.setTrace(Trace.Verbose);
            break;
        case 'messages':
            client.setTrace(Trace.Messages);
            break;
        default:
            client.setTrace(Trace.Off);
            break;
    }
}

// ============================================================================
// 状态栏管理
// ============================================================================

/**
 * 更新状态栏显示
 *
 * @param text — 状态栏文本（包含图标和状态描述）
 */
function updateStatusBar(text: string): void {
    if (!statusBarItem) {
        statusBarItem = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Right,
            50
        );
        statusBarItem.tooltip = 'Shadow Language Server';
        statusBarItem.command = 'shadow.showOutput';
    }
    statusBarItem.text = text;
    statusBarItem.show();
}

// ============================================================================
// 命令注册
// ============================================================================

/**
 * 注册所有扩展命令
 *
 * @param context — 扩展上下文
 * @param compilerPath — shadow.exe 路径
 */
function registerCommands(
    context: vscode.ExtensionContext,
    compilerPath: string | undefined
): void {
    // --- 命令: shadow.showOutput ---
    // 显示 Shadow 输出面板
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.showOutput', () => {
            outputChannel?.show(true);
        })
    );

    // --- 命令: shadow.restartServer ---
    // 重启语言服务器：停止当前客户端，重新创建并启动
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.restartServer', async () => {
            if (!compilerPath) {
                vscode.window.showErrorMessage(
                    '无法重启语言服务器：未找到 shadow.exe。请配置 shadow.compilerPath。'
                );
                return;
            }

            outputChannel?.appendLine('[信息] 正在重启 Shadow 语言服务器...');

            // 停止当前客户端
            if (client) {
                try {
                    await client.stop();
                } catch (err) {
                    outputChannel?.appendLine(`[警告] 停止旧客户端时出错: ${err}`);
                }
            }

            // 重新检测编译器路径（配置可能已变更）
            const newCompilerPath = detectCompilerPath(context);
            if (!newCompilerPath) {
                vscode.window.showErrorMessage(
                    '无法重启语言服务器：未找到 shadow.exe。请配置 shadow.compilerPath。'
                );
                updateStatusBar('$(error) Shadow: 未找到编译器');
                return;
            }

            // 创建并启动新客户端
            client = createLanguageClient(newCompilerPath);
            await startClient(client);

            outputChannel?.appendLine('[信息] Shadow 语言服务器已重启。');
            vscode.window.showInformationMessage('Shadow 语言服务器已重启。');
        })
    );

    // --- 命令: shadow.packSpk ---
    // 将目录打包为 .spk 包
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.packSpk', async (uri?: vscode.Uri) => {
            if (!compilerPath) {
                vscode.window.showErrorMessage('未找到 shadow.exe，请配置 shadow.compilerPath。');
                return;
            }

            // 获取要打包的目录路径
            let folderPath: string | undefined;
            if (uri && uri.fsPath) {
                // 从资源管理器右键菜单触发
                folderPath = uri.fsPath;
            } else {
                // 从命令面板触发，弹出文件夹选择器
                const picked = await vscode.window.showOpenDialog({
                    canSelectFiles: false,
                    canSelectFolders: true,
                    canSelectMany: false,
                    openLabel: '选择要打包的目录',
                });
                if (picked && picked.length > 0) {
                    folderPath = picked[0].fsPath;
                }
            }

            if (!folderPath) {
                return;
            }

            // 询问输出文件路径
            const defaultOut = folderPath.replace(/[\\/]+$/, '') + '.spk';
            const outputPath = await vscode.window.showInputBox({
                prompt: '输出 .spk 文件路径',
                value: defaultOut,
                validateInput: (value) => {
                    if (!value || value.trim().length === 0) {
                        return '请输入输出文件路径';
                    }
                    return null;
                },
            });

            if (!outputPath) {
                return;
            }

            // 执行打包
            outputChannel?.appendLine(`[信息] 正在打包: ${folderPath} -> ${outputPath}`);
            vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: 'Shadow: 正在打包 SPK...',
                    cancellable: false,
                },
                async () => {
                    const result = await packSpk(compilerPath!, folderPath!, outputPath);
                    if (result.success) {
                        outputChannel?.appendLine(`[信息] 打包成功: ${outputPath}`);
                        vscode.window.showInformationMessage(`SPK 包已创建: ${outputPath}`);
                    } else {
                        outputChannel?.appendLine(`[错误] 打包失败: ${result.stderr}`);
                        vscode.window.showErrorMessage(`SPK 打包失败: ${result.stderr || result.stdout}`);
                    }
                }
            );
        })
    );

    // --- 命令: shadow.unpackSpk ---
    // 将 .spk 包解包到目录
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.unpackSpk', async (uri?: vscode.Uri) => {
            if (!compilerPath) {
                vscode.window.showErrorMessage('未找到 shadow.exe，请配置 shadow.compilerPath。');
                return;
            }

            // 获取 .spk 文件路径
            let spkPath: string | undefined;
            if (uri && uri.fsPath) {
                // 从资源管理器右键菜单触发
                spkPath = uri.fsPath;
            } else {
                // 从命令面板触发，弹出文件选择器
                const picked = await vscode.window.showOpenDialog({
                    canSelectFiles: true,
                    canSelectFolders: false,
                    canSelectMany: false,
                    filters: { 'SPK 包': ['spk'] },
                    openLabel: '选择要解包的 .spk 文件',
                });
                if (picked && picked.length > 0) {
                    spkPath = picked[0].fsPath;
                }
            }

            if (!spkPath) {
                return;
            }

            // 询问输出目录路径
            const defaultDir = spkPath.replace(/\.spk$/i, '');
            const outputDir = await vscode.window.showInputBox({
                prompt: '解包目标目录',
                value: defaultDir,
                validateInput: (value) => {
                    if (!value || value.trim().length === 0) {
                        return '请输入解包目标目录';
                    }
                    return null;
                },
            });

            if (!outputDir) {
                return;
            }

            // 执行解包
            outputChannel?.appendLine(`[信息] 正在解包: ${spkPath} -> ${outputDir}`);
            vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: 'Shadow: 正在解包 SPK...',
                    cancellable: false,
                },
                async () => {
                    const result = await unpackSpk(compilerPath!, spkPath!, outputDir);
                    if (result.success) {
                        outputChannel?.appendLine(`[信息] 解包成功: ${outputDir}`);
                        vscode.window.showInformationMessage(`SPK 包已解包到: ${outputDir}`);
                    } else {
                        outputChannel?.appendLine(`[错误] 解包失败: ${result.stderr}`);
                        vscode.window.showErrorMessage(`SPK 解包失败: ${result.stderr || result.stdout}`);
                    }
                }
            );
        })
    );

    // --- 命令: shadow.listSpk ---
    // 列出 .spk 包内文件列表
    context.subscriptions.push(
        vscode.commands.registerCommand('shadow.listSpk', async (uri?: vscode.Uri) => {
            if (!compilerPath) {
                vscode.window.showErrorMessage('未找到 shadow.exe，请配置 shadow.compilerPath。');
                return;
            }

            // 获取 .spk 文件路径
            let spkPath: string | undefined;
            if (uri && uri.fsPath) {
                // 从资源管理器右键菜单触发
                spkPath = uri.fsPath;
            } else {
                // 从命令面板触发，弹出文件选择器
                const picked = await vscode.window.showOpenDialog({
                    canSelectFiles: true,
                    canSelectFolders: false,
                    canSelectMany: false,
                    filters: { 'SPK 包': ['spk'] },
                    openLabel: '选择要查看的 .spk 文件',
                });
                if (picked && picked.length > 0) {
                    spkPath = picked[0].fsPath;
                }
            }

            if (!spkPath) {
                return;
            }

            // 执行列表
            outputChannel?.appendLine(`[信息] 正在列出 SPK 包内容: ${spkPath}`);
            const { result, entries } = await listSpk(compilerPath, spkPath);

            if (result.success) {
                // 在输出通道中显示文件列表
                outputChannel?.appendLine(`[信息] SPK 包内容 (${entries.length} 个文件):`);
                outputChannel?.appendLine('---');
                for (const entry of entries) {
                    outputChannel?.appendLine(`  ${entry.name}`);
                }
                outputChannel?.appendLine('---');
                outputChannel?.show(true);

                vscode.window.showInformationMessage(
                    `SPK 包包含 ${entries.length} 个文件（详见输出面板）。`
                );
            } else {
                outputChannel?.appendLine(`[错误] 列表失败: ${result.stderr}`);
                vscode.window.showErrorMessage(
                    `SPK 列表失败: ${result.stderr || result.stdout}`
                );
            }
        })
    );
}

// ============================================================================
// 扩展生命周期
// ============================================================================

/**
 * 扩展激活入口
 *
 * 当用户首次打开 .shadow 文件或工作区包含 .shadow 文件时触发。
 * 负责：
 * 1. 创建输出通道和状态栏
 * 2. 检测 shadow.exe 路径
 * 3. 创建并启动 LanguageClient
 * 4. 注册命令
 * 5. 监听配置变更
 *
 * @param context — 扩展上下文
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
    // 创建输出通道
    outputChannel = vscode.window.createOutputChannel('Shadow Language Server');
    context.subscriptions.push(outputChannel);

    outputChannel.appendLine('[信息] Shadow 扩展正在激活...');

    // 加载内置函数文档索引（供 hover 免 LSP 解析即时显示）
    loadBuiltinDocs(context.extensionPath);

    // 检测 shadow.exe 编译器路径
    const compilerPath = detectCompilerPath(context);

    if (!compilerPath) {
        outputChannel.appendLine('[错误] 未找到 shadow.exe 编译器。');
        outputChannel.appendLine('[提示] 请通过 shadow.compilerPath 配置项手动指定路径。');
        vscode.window.showWarningMessage(
            '未找到 Shadow 编译器 (shadow.exe)。请在设置中配置 shadow.compilerPath。'
        );
        updateStatusBar('$(error) Shadow: 未找到编译器');
    } else {
        outputChannel.appendLine(`[信息] 编译器路径: ${compilerPath}`);

        // 创建并启动语言客户端
        client = createLanguageClient(compilerPath);
        await startClient(client);

        outputChannel.appendLine('[信息] Shadow 语言服务器已启动。');
    }

    // 注册命令
    registerCommands(context, compilerPath);

    // 设置激活上下文（用于命令的 when 条件）
    vscode.commands.executeCommand('setContext', 'shadow.activated', true);

    // 监听配置变更（特别是 trace.server 和 compilerPath）
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((event) => {
            // trace.server 变更
            if (event.affectsConfiguration('shadow.trace.server')) {
                applyTraceSetting();
            }

            // compilerPath 变更，提示用户重新加载窗口
            if (event.affectsConfiguration('shadow.compilerPath')) {
                outputChannel?.appendLine('[信息] 编译器路径配置已变更，需要重启语言服务器。');
                const action = '重启语言服务器';
                vscode.window
                    .showInformationMessage(
                        'Shadow 编译器路径已变更，需要重启语言服务器以应用新配置。',
                        action
                    )
                    .then((selected) => {
                        if (selected === action) {
                            vscode.commands.executeCommand('shadow.restartServer');
                        }
                    });
            }
        })
    );

    outputChannel.appendLine('[信息] Shadow 扩展激活完成。');
}

/**
 * 扩展停用入口
 *
 * 在 VSCode 关闭或扩展被卸载时调用。
 * 负责停止语言客户端，清理资源。
 */
export async function deactivate(): Promise<void> {
    outputChannel?.appendLine('[信息] Shadow 扩展正在停用...');

    // 停止语言客户端
    if (client) {
        try {
            await client.stop();
            outputChannel?.appendLine('[信息] 语言服务器已停止。');
        } catch (err) {
            outputChannel?.appendLine(`[警告] 停止语言服务器时出错: ${err}`);
        }
    }

    // 隐藏状态栏
    statusBarItem?.hide();

    // 清理激活上下文
    vscode.commands.executeCommand('setContext', 'shadow.activated', false);

    outputChannel?.appendLine('[信息] Shadow 扩展已停用。');
}
