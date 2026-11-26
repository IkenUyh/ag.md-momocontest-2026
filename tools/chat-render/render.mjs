#!/usr/bin/env node
// Dựng mọi file .txt trong một thư mục thành ảnh PNG giống ảnh chụp màn hình điện thoại.
// Cách dùng: xem README.md hoặc chạy `node render.mjs --help`.
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { parseChat, STYLES } from './src/parse.mjs';
import { renderHtml } from './src/html.mjs';

const HELP = `Cách dùng:
  npm run render -- <thư-mục-hoặc-file.txt> [thư-mục-ảnh] [tùy chọn]

Tùy chọn:
  --scale <2|3>       hệ số pixel, mặc định 3 (ảnh rộng 390 x 3 = 1170 px)
  --style <kiểu>      ép mọi file dùng một kiểu: ${STYLES.join(', ')}
  --no-statusbar      bỏ thanh trạng thái (giờ, sóng, pin) ở mọi ảnh
  --html              ghi thêm file .html cạnh ảnh để soi lỗi
  -h, --help          in hướng dẫn này

Đường dẫn tính từ thư mục bạn gõ lệnh. Thiếu thư-mục-ảnh thì ảnh ghi cạnh file .txt.`;

const WIDTH = 390;
const MIN_HEIGHT = 844;

function fail(msg) {
  console.error(`Lỗi: ${msg}\n\n${HELP}`);
  process.exit(2);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    scale: { type: 'string', default: '3' },
    style: { type: 'string' },
    'no-statusbar': { type: 'boolean', default: false },
    html: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log(HELP);
  process.exit(0);
}
if (positionals.length < 1 || positionals.length > 2) fail('cần 1 hoặc 2 đường dẫn');

const scale = Number(values.scale);
if (![2, 3].includes(scale)) fail('--scale chỉ nhận 2 hoặc 3');
if (values.style && !STYLES.includes(values.style)) fail(`--style chỉ nhận ${STYLES.join(', ')}`);

// npm run đổi thư mục làm việc sang tools/chat-render. INIT_CWD giữ thư mục người dùng gõ lệnh.
const baseDir = process.env.INIT_CWD || process.cwd();
const input = resolve(baseDir, positionals[0]);

let files;
let inputDir;
try {
  const st = await stat(input);
  if (st.isDirectory()) {
    inputDir = input;
    files = (await readdir(input))
      .filter((f) => extname(f).toLowerCase() === '.txt')
      .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
      .map((f) => join(input, f));
  } else {
    inputDir = resolve(input, '..');
    files = [input];
  }
} catch {
  fail(`không tìm thấy ${input}`);
}
if (!files.length) fail(`không có file .txt nào trong ${input}`);

const outDir = positionals[1] ? resolve(baseDir, positionals[1]) : inputDir;
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: WIDTH, height: MIN_HEIGHT },
  deviceScaleFactor: scale,
  locale: 'vi-VN',
});
const page = await context.newPage();

let errors = 0;
for (const file of files) {
  const name = basename(file, extname(file));
  try {
    const chat = parseChat(await readFile(file, 'utf8'));
    if (values.style) chat.meta.style = values.style;
    if (values['no-statusbar']) chat.meta.statusbar = false;
    for (const w of chat.warnings) console.warn(`  cảnh báo ${name}.txt: ${w}`);

    const html = renderHtml(chat);
    if (values.html) await writeFile(join(outDir, `${name}.html`), html);
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const out = join(outDir, `${name}.png`);
    await page.screenshot({ path: out, fullPage: true });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`ok  ${name}.png  ${chat.meta.style}  ${WIDTH * scale}x${height * scale}`);
  } catch (err) {
    errors++;
    console.error(`lỗi ${name}.txt: ${err.message}`);
  }
}

await browser.close();
console.log(`\nXong ${files.length - errors}/${files.length} ảnh trong ${outDir}`);
process.exit(errors ? 1 : 0);
