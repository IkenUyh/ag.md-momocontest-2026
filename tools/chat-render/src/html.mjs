// Dựng HTML cho một đoạn chat. Ba kiểu chỉ gợi bố cục chung của ứng dụng nhắn tin,
// không dùng logo, icon hay tên thương hiệu thật.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyMessage } from './parse.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const css = readFileSync(join(here, 'styles.css'), 'utf8');

// Nhúng font Roboto (các phần latin, latin-ext, vietnamese) dạng base64 để ảnh
// giống nhau trên Linux, Windows, macOS và hiện đủ dấu tiếng Việt.
let fontCssCache = null;
function fontCss() {
  if (fontCssCache) return fontCssCache;
  const pkgDir = dirname(require.resolve('@fontsource/roboto/package.json'));
  const blocks = [];
  for (const weight of [400, 500, 700]) {
    const src = readFileSync(join(pkgDir, `${weight}.css`), 'utf8');
    const re = /\/\* roboto-(latin|latin-ext|vietnamese)-\d+-normal \*\/\s*(@font-face\s*\{[^}]*\})/g;
    for (const m of src.matchAll(re)) {
      const block = m[2].replace(/src:[^;]*;/, (decl) => {
        const file = decl.match(/url\(\.\/files\/([^)]+\.woff2)\)/)[1];
        const b64 = readFileSync(join(pkgDir, 'files', file)).toString('base64');
        return `src: url(data:font/woff2;base64,${b64}) format('woff2');`;
      });
      blocks.push(block.replace(/font-display:\s*swap;/, 'font-display: block;'));
    }
  }
  fontCssCache = blocks.join('\n');
  return fontCssCache;
}

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const TLDS = 'vn|com|net|org|info|xyz|top|cc|online|site|shop|link|me|io|app|club|live|vip|click|asia|biz|example';
const URL_SRC = `(?:https?:\\/\\/|www\\.)[^\\s<>"]+|\\b[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:${TLDS})\\b(?:\\/[^\\s<>"]*)?`;
const AMOUNT_SRC = String.raw`\d{1,3}(?:[.,]\d{3})+(?:\s?(?:đ|₫|vnđ|vnd|đồng))?|\d+(?:[.,]\d+)?\s?(?:k|tr|triệu|nghìn|ngàn|đ|₫|vnđ|vnd)(?![\p{L}\d])`;
const TOKEN_RE = new RegExp(`(${URL_SRC})|(${AMOUNT_SRC})`, 'giu');

/** Tô link, giữ số tiền không bị ngắt dòng, giữ xuống dòng. */
export function formatText(text) {
  let out = '';
  let pos = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    out += esc(text.slice(pos, m.index));
    if (m[1]) {
      // Dấu câu cuối link thường không thuộc link.
      const trail = m[1].match(/[.,!?;:)]+$/)?.[0] ?? '';
      const url = trail ? m[1].slice(0, -trail.length) : m[1];
      out += `<span class="link">${esc(url)}</span>${esc(trail)}`;
    } else {
      out += `<span class="amount">${esc(m[2])}</span>`;
    }
    pos = m.index + m[0].length;
  }
  out += esc(text.slice(pos));
  return out.replace(/\n/g, '<br>');
}

const PERSON_SVG =
  '<svg viewBox="0 0 24 24" class="avatar-person"><circle cx="12" cy="9" r="4"/><path d="M4.5 20a7.5 7.5 0 0115 0z"/></svg>';

/** Chữ cái đầu của từ cuối có chữ (tên Việt gọi theo tên). Số điện thoại thì vẽ hình người. */
function avatarContent(name) {
  const words = name.trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (!words.length) return PERSON_SVG;
  return esc(words[words.length - 1][0].toLocaleUpperCase('vi'));
}

function avatarHue(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

function avatar(meta, cls) {
  const name = meta.contact;
  const content = meta.avatar ? esc([...meta.avatar].slice(0, 2).join('')) : avatarContent(name);
  return `<div class="avatar ${cls}" style="--hue:${avatarHue(name)}">${content}</div>`;
}

// Icon nét đơn giản, vẽ tay, không lấy từ bộ icon của ứng dụng nào.
const ICONS = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M6.5 3.5l3 .5 1.2 3.6-2 1.4a11 11 0 005.3 5.3l1.4-2 3.6 1.2.5 3a2 2 0 01-2 2A16 16 0 014.5 5.5a2 2 0 012-2z"/></svg>',
  video: '<svg viewBox="0 0 24 24"><rect x="3" y="6.5" width="12" height="11" rx="2"/><path d="M15 10.5l6-3.5v10l-6-3.5z"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5a6 6 0 0012 0M12 17.5v3"/></svg>',
  smile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 007 0M9 9.5v.5M15 9.5v.5"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

function statusBar(meta) {
  if (!meta.statusbar) return '';
  const level = Math.max(0, Math.min(100, meta.battery));
  return `<div class="statusbar">
  <span class="sb-time">${esc(meta.time)}</span>
  <span class="sb-right">
    <svg class="sb-signal" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
    <svg class="sb-wifi" viewBox="0 0 16 12"><path d="M8 11.5l2.2-2.6a3.2 3.2 0 00-4.4 0z"/><path d="M3.6 6.6a6.4 6.4 0 018.8 0l-1.3 1.5a4.4 4.4 0 00-6.2 0z"/><path d="M1.3 3.9a9.8 9.8 0 0113.4 0l-1.3 1.5a7.8 7.8 0 00-10.8 0z"/></svg>
    <span class="sb-battery"><span class="sb-level" style="width:${level}%"></span></span>
    <span class="sb-pct">${level}%</span>
  </span>
</div>`;
}

function header(meta) {
  const name = esc(meta.contact);
  const sub = meta.subtitle ? esc(meta.subtitle) : '';
  if (meta.style === 'zalo-like') {
    return `<header class="chat-header">
  <span class="icon">${ICONS.back}</span>
  <div class="hd-text"><div class="hd-name">${name}</div><div class="hd-sub">${sub || 'Vừa mới truy cập'}</div></div>
  <span class="icon">${ICONS.phone}</span><span class="icon">${ICONS.video}</span><span class="icon">${ICONS.menu}</span>
</header>`;
  }
  if (meta.style === 'messenger-like') {
    return `<header class="chat-header">
  <span class="icon accent">${ICONS.back}</span>
  <div class="hd-avatar">${avatar(meta, 'lg')}<span class="online-dot"></span></div>
  <div class="hd-text"><div class="hd-name">${name}</div><div class="hd-sub">${sub || 'Đang hoạt động'}</div></div>
  <span class="icon accent">${ICONS.phone}</span><span class="icon accent">${ICONS.video}</span><span class="icon accent">${ICONS.info}</span>
</header>`;
  }
  return `<header class="chat-header">
  <span class="icon accent hd-back">${ICONS.back}</span>
  <div class="hd-center">${avatar(meta, 'lg')}<div class="hd-name">${name}</div>${sub ? `<div class="hd-sub">${sub}</div>` : ''}</div>
</header>`;
}

function composer(style) {
  if (style === 'zalo-like') {
    return `<footer class="composer">
  <span class="icon">${ICONS.smile}</span><span class="cp-input">Tin nhắn</span>
  <span class="icon">${ICONS.dots}</span><span class="icon">${ICONS.mic}</span><span class="icon">${ICONS.image}</span>
</footer>`;
  }
  if (style === 'messenger-like') {
    return `<footer class="composer">
  <span class="icon accent">${ICONS.plus}</span><span class="icon accent">${ICONS.camera}</span><span class="icon accent">${ICONS.image}</span><span class="icon accent">${ICONS.mic}</span>
  <span class="cp-input">Nhắn tin</span><span class="icon accent">${ICONS.send}</span>
</footer>`;
  }
  return `<footer class="composer">
  <span class="icon">${ICONS.plus}</span><span class="cp-input">Tin nhắn văn bản</span><span class="icon accent">${ICONS.send}</span>
</footer>`;
}

function bubbleBody(msg) {
  const c = classifyMessage(msg.text);
  if (c.kind === 'image') {
    return {
      cls: 'media',
      html: `<div class="photo"><span>[Hình ảnh]</span>${c.caption ? `<small>${esc(c.caption)}</small>` : ''}</div>`,
    };
  }
  if (c.kind === 'transfer') {
    return {
      cls: 'media',
      html: `<div class="transfer">
  <div class="tf-label">Chuyển tiền</div>
  <div class="tf-amount">${esc(c.amount)}</div>
  ${c.note ? `<div class="tf-note">${esc(c.note)}</div>` : ''}
  <div class="tf-status"><span class="icon">${ICONS.check}</span>Đã chuyển</div>
</div>`,
    };
  }
  return { cls: '', html: `<div class="text">${formatText(msg.text)}</div>` };
}

function thread(meta, items) {
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.type === 'date') {
      out.push(`<div class="divider date"><span>${esc(it.text)}</span></div>`);
      continue;
    }
    if (it.type === 'system') {
      out.push(`<div class="divider system"><span>${esc(it.text)}</span></div>`);
      continue;
    }
    const prev = items[i - 1];
    const next = items[i + 1];
    const first = !(prev && prev.type === 'msg' && prev.from === it.from);
    const lastInGroup = !(next && next.type === 'msg' && next.from === it.from);

    // Giờ của nhóm: lấy giờ ghi rõ gần nhất trong nhóm, hiện ở tin cuối nhóm.
    let groupTime = it.time;
    if (lastInGroup && !groupTime) {
      for (let j = i - 1; j >= 0 && items[j].type === 'msg' && items[j].from === it.from; j--) {
        if (items[j].time) {
          groupTime = items[j].time;
          break;
        }
      }
    }

    const body = bubbleBody(it);
    const pos = [first ? 'first' : '', lastInGroup ? 'last' : ''].join(' ');
    // zalo-like: ảnh đại diện ở tin đầu nhóm. messenger-like: ở tin cuối nhóm. sms-like: không có.
    let avatarHtml = '';
    if (it.from === 'other' && meta.style !== 'sms-like') {
      const show = meta.style === 'zalo-like' ? first : lastInGroup;
      avatarHtml = show ? avatar(meta, 'sm') : '<div class="avatar-gap"></div>';
    }

    let timeInside = '';
    let timeBelow = '';
    if (meta.style === 'zalo-like' && lastInGroup && groupTime) timeInside = `<div class="msg-time">${esc(groupTime)}</div>`;
    if (meta.style === 'sms-like' && lastInGroup && groupTime) timeBelow = `<div class="msg-time-below">${esc(groupTime)}</div>`;
    if (meta.style === 'messenger-like' && it.time && first) {
      out.push(`<div class="divider date"><span>${esc(it.time)}</span></div>`);
    }

    out.push(`<div class="row ${it.from} ${pos}">
  ${avatarHtml}
  <div class="bubble ${body.cls}">${body.html}${timeInside}</div>
</div>${timeBelow ? `<div class="row-meta ${it.from}">${timeBelow}</div>` : ''}`);
  }
  return out.join('\n');
}

/**
 * @param {{ meta: object, items: object[] }} chat
 * @returns {string} trang HTML đầy đủ
 */
export function renderHtml(chat) {
  const { meta, items } = chat;
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${fontCss()}
${css}
</style>
</head>
<body>
<div class="phone style-${meta.style}">
${statusBar(meta)}
${header(meta)}
<main class="thread">
${thread(meta, items)}
</main>
${composer(meta.style)}
</div>
</body>
</html>`;
}
