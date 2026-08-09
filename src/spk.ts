/**
 * spk.ts — SPK 包管理模块
 *
 * 提供 Shadow .spk 包（ZIP STORE 格式）的打包、解包和列表功能。
 * 通过 child_process.execFile 调用 shadow.exe 的 pack/unpack/list 子命令实现。
 *
 * @module spk
 */

import * as child_process from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

/**
 * SPK 操作结果
 */
export interface SpkResult {
    /** 操作是否成功 */
    success: boolean;
    /** 标准输出内容 */
    stdout: string;
    /** 标准错误内容 */
    stderr: string;
    /** 退出码（成功时为 0） */
    exitCode: number | null;
}

/**
 * SPK 包内容条目
 */
export interface SpkListEntry {
    /** 文件名 */
    name: string;
}

/**
 * 执行 shadow.exe 子命令的通用辅助函数
 *
 * @param compilerPath — shadow.exe 可执行文件路径
 * @param args — 命令行参数数组
 * @param cwd — 工作目录（可选）
 * @returns Promise<SpkResult> 包含执行结果
 */
function execSpk(
    compilerPath: string,
    args: string[],
    cwd?: string
): Promise<SpkResult> {
    return new Promise((resolve) => {
        // 使用 execFile 执行 shadow.exe，避免 shell 注入风险
        const child = child_process.execFile(
            compilerPath,
            args,
            {
                cwd: cwd,
                maxBuffer: 10 * 1024 * 1024, // 10MB 缓冲区上限
                timeout: 60000,               // 60 秒超时
                windowsHide: true,            // Windows 下隐藏控制台窗口
            },
            (error, stdout, stderr) => {
                if (error) {
                    // 执行出错（包括非零退出码）
                    resolve({
                        success: false,
                        stdout: stdout ? stdout.toString() : '',
                        stderr: stderr ? stderr.toString() : '',
                        exitCode: error.killed ? -1 : (error as any).code ?? 1,
                    });
                } else {
                    // 执行成功
                    resolve({
                        success: true,
                        stdout: stdout ? stdout.toString() : '',
                        stderr: stderr ? stderr.toString() : '',
                        exitCode: 0,
                    });
                }
            }
        );
    });
}

/**
 * 将目录打包为 .spk 包
 *
 * 调用 shadow.exe pack <dir> <out.spk>，将指定目录下的所有文件
 * 打包为 ZIP STORE 格式的 .spk 包文件。
 *
 * @param compilerPath — shadow.exe 可执行文件路径
 * @param folderPath — 要打包的源目录路径
 * @param outputPath — 输出 .spk 文件路径（可选，默认为同名 .spk 文件）
 * @returns Promise<SpkResult> 打包结果
 */
export async function packSpk(
    compilerPath: string,
    folderPath: string,
    outputPath?: string
): Promise<SpkResult> {
    // 如果未指定输出路径，使用源目录名 + .spk 扩展名
    const outPath = outputPath || (folderPath.replace(/[\\/]+$/, '') + '.spk');

    // 构造命令行参数: shadow.exe pack <dir> <out.spk>
    const args = ['pack', folderPath, outPath];

    return execSpk(compilerPath, args);
}

/**
 * 将 .spk 包解包到目录
 *
 * 调用 shadow.exe unpack <pkg.spk> <dir>，将 .spk 包中的所有文件
 * 解包到指定目录。
 *
 * @param compilerPath — shadow.exe 可执行文件路径
 * @param spkPath — .spk 包文件路径
 * @param outputDir — 解包目标目录（可选，默认为包名去掉扩展名）
 * @returns Promise<SpkResult> 解包结果
 */
export async function unpackSpk(
    compilerPath: string,
    spkPath: string,
    outputDir?: string
): Promise<SpkResult> {
    // 如果未指定输出目录，使用包名（去掉 .spk 扩展名）
    const outDir = outputDir || spkPath.replace(/\.spk$/i, '');

    // 构造命令行参数: shadow.exe unpack <pkg.spk> <dir>
    const args = ['unpack', spkPath, outDir];

    return execSpk(compilerPath, args);
}

/**
 * 列出 .spk 包内文件列表
 *
 * 调用 shadow.exe list <pkg.spk>，输出包内所有文件名（换行分隔）。
 *
 * @param compilerPath — shadow.exe 可执行文件路径
 * @param spkPath — .spk 包文件路径
 * @returns Promise<{ result: SpkResult; entries: SpkListEntry[] }>
 *          包含执行结果和解析后的文件列表
 */
export async function listSpk(
    compilerPath: string,
    spkPath: string
): Promise<{ result: SpkResult; entries: SpkListEntry[] }> {
    // 构造命令行参数: shadow.exe list <pkg.spk>
    const args = ['list', spkPath];

    const result = await execSpk(compilerPath, args);

    // 解析输出：每行一个文件名
    const entries: SpkListEntry[] = [];
    if (result.success && result.stdout) {
        const lines = result.stdout.split(/\r?\n/);
        for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.length > 0) {
                entries.push({ name: trimmed });
            }
        }
    }

    return { result, entries };
}

/**
 * 检查路径是否为 .spk 文件
 *
 * @param filePath — 文件路径
 * @returns 是否为 .spk 文件
 */
export function isSpkFile(filePath: string): boolean {
    return filePath.toLowerCase().endsWith('.spk') && fs.existsSync(filePath);
}

/**
 * 从 .spk 文件路径推断解包目录名
 *
 * @param spkPath — .spk 文件路径
 * @returns 推断的目录路径
 */
export function inferUnpackDir(spkPath: string): string {
    const parsed = path.parse(spkPath);
    return path.join(parsed.dir, parsed.name);
}
