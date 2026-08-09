/**
 * esbuild 构建脚本
 *
 * 将 TypeScript 源码打包为单个 CommonJS 模块，
 * 供 VSCode 扩展宿主加载。
 */
const esbuild = require('esbuild');

/** 是否为监听模式（通过 --watch 参数触发） */
const watch = process.argv.includes('--watch');

/** 是否为生产构建（通过 --production 参数或 NODE_ENV 触发） */
const isProduction = process.argv.includes('--production') || process.env.NODE_ENV === 'production';

/** 构建配置 */
const buildOptions = {
    entryPoints: ['src/extension.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: 'dist/extension.js',
    external: ['vscode'],
    sourcemap: true,
    target: 'node18',
    logLevel: 'info',
    minify: isProduction,
};

async function main() {
    if (watch) {
        // 监听模式：启动增量构建上下文，文件变更时自动重新打包
        const ctx = await esbuild.context(buildOptions);
        await ctx.watch();
        console.log('[esbuild] 监听模式已启动，等待文件变更...');
    } else {
        // 单次构建模式
        await esbuild.build(buildOptions);
        console.log('[esbuild] 构建完成。');
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
