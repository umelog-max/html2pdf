#!/usr/bin/env node
// ローカルHTMLファイルを「見やすく」PDFに変換する都度実行CLI。
// 使い方:
//   node html2pdf.js page.html                 → page.pdf を同じ場所に出力
//   node html2pdf.js a.html b.html c.html       → 複数まとめて変換
//   node html2pdf.js *.html                     → シェルのワイルドカードもOK
//   node html2pdf.js page.html -o ~/Desktop/    → 出力先フォルダを指定
//   node html2pdf.js page.html --landscape      → 横向き
//   node html2pdf.js page.html --format Letter  → 用紙サイズ（既定 A4）
//   node html2pdf.js page.html --scale 0.9      → 拡大縮小（0.1〜2.0）
//
// 特徴:
//   - 相対パスのCSS/画像も file:// で正しく読み込む
//   - print 用CSS（@media print）を尊重し、背景色・背景画像も印刷
//   - Webフォント等の読み込みを待ってから出力
//   - 余白は控えめ・A4 既定で「紙にして読みやすい」設定

import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

function parseArgs(argv) {
  const opts = {
    inputs: [],
    outDir: null,
    landscape: false,
    format: 'A4',
    scale: 1,
    margin: '12mm',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-o' || a === '--out') opts.outDir = argv[++i];
    else if (a === '--landscape') opts.landscape = true;
    else if (a === '--format') opts.format = argv[++i];
    else if (a === '--scale') opts.scale = parseFloat(argv[++i]);
    else if (a === '--margin') opts.margin = argv[++i];
    else if (a === '-h' || a === '--help') opts.help = true;
    else opts.inputs.push(a);
  }
  return opts;
}

const HELP = `html2pdf - ローカルHTMLを見やすくPDFに変換

使い方:
  node html2pdf.js <input.html> [...more.html] [オプション]

オプション:
  -o, --out <dir>     出力先フォルダ（既定: 入力と同じ場所）
  --landscape         横向き
  --format <size>     用紙サイズ A4 / A3 / Letter など（既定 A4）
  --scale <0.1-2.0>   拡大縮小（既定 1.0）
  --margin <値>       余白 例 12mm / 0.5in（既定 12mm）
  -h, --help          このヘルプ`;

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.help || opts.inputs.length === 0) {
    console.log(HELP);
    process.exit(opts.help ? 0 : 1);
  }

  // 入力ファイルの存在チェック
  const files = [];
  for (const inp of opts.inputs) {
    const abs = path.resolve(inp);
    if (!fs.existsSync(abs)) {
      console.error(`⚠️  見つかりません: ${inp}`);
      continue;
    }
    files.push(abs);
  }
  if (files.length === 0) {
    console.error('変換できるファイルがありませんでした。');
    process.exit(1);
  }

  // --scale は Chromium 仕様で 0.1〜2.0 のみ。範囲外は分かりにくいエラーで落ちるので事前検証
  if (Number.isNaN(opts.scale) || opts.scale < 0.1 || opts.scale > 2) {
    console.error(`⚠️  --scale は 0.1〜2.0 で指定してください（指定値: ${process.argv.join(' ').match(/--scale\s+(\S+)/)?.[1] ?? opts.scale}）`);
    process.exit(1);
  }

  if (opts.outDir) fs.mkdirSync(path.resolve(opts.outDir), { recursive: true });

  const browser = await chromium.launch();
  let ok = 0;
  let failed = 0;
  try {
    const page = await browser.newPage();

    for (const abs of files) {
      try {
        const url = pathToFileURL(abs).href;
        // DOM構築 + ネットワーク静穏まで待つ（CSS/画像/フォントの取りこぼし防止）。
        // 外部リソースを読み続けるページで固まらないよう 30秒で諦め、load 完了で続行
        try {
          await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
        } catch {
          console.warn(`   ⏳ ${path.basename(abs)}: 読み込みが長いので load 完了時点で続行します`);
          await page.goto(url, { waitUntil: 'load', timeout: 30000 });
        }
        // Webフォントの確定を待つ
        await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));

        const base = path.basename(abs).replace(/\.(mhtml|mht|xhtml|html?)$/i, '') + '.pdf';
        const outPath = opts.outDir
          ? path.join(path.resolve(opts.outDir), base)
          : path.join(path.dirname(abs), base);

        await page.pdf({
          path: outPath,
          format: opts.format,
          landscape: opts.landscape,
          scale: opts.scale,
          printBackground: true, // 背景色・背景画像も出す
          preferCSSPageSize: true, // HTML側に @page 指定があれば優先
          margin: {
            top: opts.margin,
            bottom: opts.margin,
            left: opts.margin,
            right: opts.margin,
          },
        });

        console.log(`✅ ${path.basename(abs)} → ${outPath}`);
        ok++;
      } catch (err) {
        // 1ファイルの失敗で残りを止めない
        console.error(`❌ ${path.basename(abs)}: ${err.message}`);
        failed++;
      }
    }
  } finally {
    await browser.close(); // 途中で何が起きても必ず閉じる
  }

  if (files.length > 1 || failed > 0) {
    console.log(`\n完了: 成功 ${ok} 件 / 失敗 ${failed} 件`);
  }
  if (failed > 0 && ok === 0) process.exit(1);
}

main().catch((err) => {
  console.error('エラー:', err.message);
  process.exit(1);
});
