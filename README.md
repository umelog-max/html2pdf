# html2pdf

ローカルに保存した HTML ファイルを、読みやすい PDF に変換するコマンドラインツールです。内部で Playwright（Chromium）を使い、ブラウザの印刷機能と同じ仕組みで PDF を作ります。

## 主な機能

- HTML ファイルを PDF に変換（PDF は元の HTML と同じフォルダに作成）
- 複数ファイルをまとめて変換（`*.html` のようなワイルドカードも可）
- オプション
  - `-o, --out <dir>`：出力先フォルダを指定
  - `--landscape`：横向き
  - `--format <size>`：用紙サイズ（A4 / A3 / Letter など。既定は A4）
  - `--scale <0.1-2.0>`：拡大縮小（既定 1.0）
  - `--margin <値>`：余白（例 `12mm` / `0.5in`。既定 12mm）
  - `-h, --help`：ヘルプ表示
- 1ファイルの変換に失敗しても残りは続け、最後に成功・失敗の件数を表示

## 使用技術

- Node.js（ES Modules）
- Playwright（Chromium の PDF 出力機能）

## 動かし方

### 必要なもの

- Node.js 18 以上（Playwright の要件。作者は v26 で動作確認）

### 手順

1. リポジトリを取得して依存パッケージを入れる
   ```bash
   git clone https://github.com/umelog-max/html2pdf.git
   cd html2pdf
   npm install
   npx playwright install chromium
   ```
2. 変換する
   ```bash
   # page.html と同じ場所に page.pdf ができる
   node html2pdf.js page.html

   # 複数まとめて / 出力先を指定
   node html2pdf.js a.html b.html -o ~/Desktop/

   # 横向き・用紙サイズ・拡大縮小・余白
   node html2pdf.js page.html --landscape --format Letter --scale 0.9 --margin 8mm
   ```

どこからでも呼べるようにしたい場合は、`~/.zshrc` などにエイリアスを追加します。

```bash
alias html2pdf="node /path/to/html2pdf/html2pdf.js"
```

## 想定している使い方

1. Web ページをブラウザで「Web ページ、完全」として保存する（画像・CSS が `_files` フォルダに保存される）
2. 保存した `.html` をこのツールに渡す
3. 同じ場所に `.pdf` ができる

## 工夫した点

- ファイルを `file://` の URL として開くので、相対パスで書かれた CSS や画像も読み込まれます
- ページの読み込みは「通信が落ち着くまで」待ちます。外部リソースを読み続けるページで止まらないよう、30秒で切り上げて読み込み完了の時点で続行します
- Web フォントの読み込み完了（`document.fonts.ready`）を待ってから PDF にしています
- 背景色・背景画像も出力し（`printBackground`）、HTML 側に `@page` の指定があればそちらを優先します
- `--scale` は Chromium の仕様で 0.1〜2.0 しか使えないため、範囲外の値は変換前に分かりやすいメッセージで止めています
- 途中でエラーが起きてもブラウザを必ず閉じるようにしています

## 開発の進め方

Claude Code を使って開発し、生成されたコードを自分で確認・修正しながら仕上げました。
