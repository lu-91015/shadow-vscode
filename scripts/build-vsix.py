#!/usr/bin/env python3
"""手工打包 Shadow 扩展 .vsix（绕过 vsce 在 Windows 沙箱里的 trash/safe-delete 失败）。

用法：python3 scripts/build-vsix.py
- 复用已安装扩展的 .vsixmanifest（来自 c:/Users/cxyu/.vscode/extensions/shadow-lang.shadow-0.5.0/.vsixmanifest）
- 重新生成 [Content_Types].xml
- 按 vsce 的包含集打包 extension/ 目录
"""
import os
import zipfile
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST_SRC = r"c:/Users/cxyu/.vscode/extensions/shadow-lang.shadow-0.5.0/.vsixmanifest"
OUT = os.path.join(ROOT, "shadow-0.5.0.vsix")

# 与 vsce 包含集一致（受 .vscodeignore 排除 src/**、node_modules/**、*.ts 等）
FILES = [
    "README.md",
    "esbuild.js",
    "language-configuration.json",
    "package.json",
    "data/builtin-docs.json",
    "dist/extension.js",
    "bin/cindex.exe",
    "scripts/gen-builtin-docs.mjs",
    "snippets/shadow.json",
    "syntaxes/shadow.tmLanguage.json",
]

CONTENT_TYPES = '''<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="vsixmanifest" ContentType="application/vnd.ms-package.vsixmanifest+xml" />
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="js" ContentType="application/javascript" />
  <Default Extension="mjs" ContentType="application/javascript" />
  <Default Extension="md" ContentType="text/markdown" />
  <Default Extension="exe" ContentType="application/octet-stream" />
</Types>
'''

for f in FILES:
    p = os.path.join(ROOT, f)
    if not os.path.exists(p):
        print("MISSING:", f)
        sys.exit(1)

if not os.path.exists(MANIFEST_SRC):
    print("MISSING manifest:", MANIFEST_SRC)
    sys.exit(1)

with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    # [Content_Types].xml 必须是 zip 的第一个条目（OPC 规范）
    z.writestr('[Content_Types].xml', CONTENT_TYPES)
    with open(MANIFEST_SRC, 'r', encoding='utf-8') as mf:
        z.writestr('extension.vsixmanifest', mf.read())
    for f in FILES:
        z.write(os.path.join(ROOT, f), 'extension/' + f.replace('\\', '/'))

print("wrote", OUT, os.path.getsize(OUT), "bytes")
