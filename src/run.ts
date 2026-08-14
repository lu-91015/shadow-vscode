/**
 * run.ts — 运行 Shadow 源文件
 *
 * 在集成终端中调用 `shadow.exe <file>.shadow --run`（编译 + 链接 + 运行），
 * 实时展示程序输出，并支持交互式程序（如 HTTP 服务、需要 stdin 的 CLI）。
 *
 * 目标文件解析优先级：
 *   1. 从资源管理器右键传入的 URI（explorer/context）
 *   2. 当前活动编辑器中的 .shadow 文件（编辑器标题栏按钮 / 命令面板）
 *   3. 文件选择对话框
 *
 * @module run
 */

import * as vscode from 'vscode';
import * as path from 'path';

/**
 * 运行一个 .shadow 文件。
 *
 * @param compilerPath — shadow.exe 可执行文件路径
 * @param uri — 可选：从资源管理器右键菜单传入的文件 URI
 */
export async function runShadowFile(
    compilerPath: string,
    uri?: vscode.Uri
): Promise<void> {
    // --- 1. 解析目标文件 ---
    let target: string | undefined;

    if (uri && uri.fsPath) {
        // 资源管理器右键菜单触发
        target = uri.fsPath;
    } else {
        // 命令面板 / 编辑器标题栏触发：取当前活动编辑器
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.fileName.toLowerCase().endsWith('.shadow')) {
            // 若有未保存改动，先保存，保证运行的是最新内容
            if (editor.document.isDirty) {
                await editor.document.save();
            }
            target = editor.document.fileName;
        }
    }

    if (!target) {
        // 都没有：弹出文件选择器
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            filters: { 'Shadow 文件': ['shadow'] },
            openLabel: '选择要运行的 Shadow 文件',
        });
        if (picked && picked.length > 0) {
            target = picked[0].fsPath;
        }
    }

    if (!target) {
        return;
    }

    if (!target.toLowerCase().endsWith('.shadow')) {
        vscode.window.showErrorMessage('Shadow: 只能运行 .shadow 源文件。');
        return;
    }

    // --- 2. 在文件所在目录打开集成终端并运行 ---
    // cwd 设为文件目录，保证相对 import / shadow.sbg 依赖解析正确。
    const dir = path.dirname(target);
    const term = vscode.window.createTerminal({
        name: `Shadow: ${path.basename(target)}`,
        cwd: dir,
    });
    term.show(true);

    // 直接调用可执行文件（execFile 风格），路径含空格也已用双引号包裹。
    term.sendText(`"${compilerPath}" "${target}" --run`);

    vscode.window.showInformationMessage(`Shadow: 正在运行 ${path.basename(target)}`);
}
