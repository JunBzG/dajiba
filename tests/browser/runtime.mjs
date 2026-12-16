import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const DEFAULT_ARGS = [
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
];

function extractServerlessLibs(pkgRoot) {
  const libRoot = '/tmp/dajiba-chromium-libs';
  const libDir = path.join(libRoot, 'lib');
  if (fs.existsSync(path.join(libDir, 'libnspr4.so'))) return libDir;
  fs.mkdirSync(libRoot, { recursive: true });
  const compressed = path.join(pkgRoot, 'bin', 'al2023.tar.br');
  const tarPath = path.join(libRoot, 'libs.tar');
  fs.writeFileSync(tarPath, zlib.brotliDecompressSync(fs.readFileSync(compressed)));
  execFileSync('tar', ['-xf', tarPath, '-C', libRoot], { stdio: 'ignore' });
  if (!fs.existsSync(path.join(libDir, 'libnspr4.so'))) {
    throw new Error('Chromium 依赖库解压失败：' + libDir);
  }
  return libDir;
}

export async function launchBrowser(extraArgs = []) {
  const edge = process.env.EDGE_PATH || (process.platform === 'win32'
    ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    : '');
  let executablePath = edge;
  let args = [...DEFAULT_ARGS, ...extraArgs];

  if (!executablePath) {
    const mod = await import('@sparticuz/chromium');
    const serverless = mod.default;
    executablePath = await serverless.executablePath();
    const pkgRoot = path.dirname(path.dirname(fileURLToPath(import.meta.resolve('@sparticuz/chromium'))));
    const libDir = extractServerlessLibs(pkgRoot);
    process.env.LD_LIBRARY_PATH = libDir + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
    args = [...serverless.args, ...args];
  }

  return chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args,
  });
}
