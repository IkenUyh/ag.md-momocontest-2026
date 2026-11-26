// Đọc file văn bản đoạn chat thành dữ liệu có cấu trúc.
// Định dạng mô tả trong README.md.

export const STYLES = ['zalo-like', 'messenger-like', 'sms-like'];

const DEFAULT_META = {
  style: 'zalo-like',
  contact: 'Người lạ',
  subtitle: '',
  avatar: '',
  time: '09:41',
  statusbar: true,
  battery: 76,
};

const META_KEYS = new Set(Object.keys(DEFAULT_META));
const TIME_RE = /^\d{1,2}:\d{2}$/;
const MSG_RE = /^(me|other)(?:\s+(\d{1,2}:\d{2}))?\s*:\s?(.*)$/i;
const DIRECTIVE_RE = /^(date|system)\s*:\s?(.*)$/i;

function parseBool(value) {
  return !/^(off|false|no|0|tắt|khong|không)$/i.test(value.trim());
}

/**
 * @param {string} text nội dung file .txt
 * @returns {{ meta: object, items: object[], warnings: string[] }}
 */
export function parseChat(text) {
  const warnings = [];
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');

  const sepIndex = lines.findIndex((l) => l.trim() === '---');
  const headerLines = sepIndex === -1 ? [] : lines.slice(0, sepIndex);
  const bodyLines = sepIndex === -1 ? lines : lines.slice(sepIndex + 1);
  if (sepIndex === -1) warnings.push('không có dòng "---", dùng thông tin mặc định cho thanh trên');

  const meta = { ...DEFAULT_META };
  headerLines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const m = line.match(/^([a-z_]+)\s*:\s*(.*)$/i);
    if (!m) {
      warnings.push(`dòng ${i + 1}: không hiểu "${line}" ở phần đầu`);
      return;
    }
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (!META_KEYS.has(key)) {
      warnings.push(`dòng ${i + 1}: bỏ qua khóa lạ "${key}"`);
      return;
    }
    if (key === 'statusbar') meta.statusbar = parseBool(value);
    else if (key === 'battery') {
      const n = Number.parseInt(value, 10);
      if (Number.isNaN(n) || n < 0 || n > 100) warnings.push(`dòng ${i + 1}: battery phải từ 0 đến 100`);
      else meta.battery = n;
    } else if (key === 'time' && !TIME_RE.test(value)) {
      warnings.push(`dòng ${i + 1}: time phải dạng HH:MM`);
    } else if (key === 'style') {
      const style = value.toLowerCase();
      if (!STYLES.includes(style)) warnings.push(`dòng ${i + 1}: style "${value}" không có, dùng ${meta.style}`);
      else meta.style = style;
    } else meta[key] = value;
  });

  const items = [];
  let last = null;
  const offset = sepIndex === -1 ? 0 : sepIndex + 1;
  bodyLines.forEach((raw, i) => {
    const lineNo = offset + i + 1;
    const line = raw.trimEnd();
    if (!line.trim()) return;

    const msg = line.match(MSG_RE);
    if (msg) {
      last = { type: 'msg', from: msg[1].toLowerCase(), time: msg[2] || null, text: msg[3] };
      items.push(last);
      return;
    }
    const dir = line.match(DIRECTIVE_RE);
    if (dir) {
      items.push({ type: dir[1].toLowerCase(), text: dir[2].trim() });
      last = null;
      return;
    }
    if (last) {
      last.text = last.text ? `${last.text}\n${line.trim()}` : line.trim();
      return;
    }
    warnings.push(`dòng ${lineNo}: bỏ qua "${line.trim()}" vì không bắt đầu bằng me:, other:, date: hoặc system:`);
  });

  if (!items.some((it) => it.type === 'msg')) warnings.push('đoạn chat không có tin nhắn nào');
  return { meta, items, warnings };
}

const IMAGE_RE = /^\[(?:Hình ảnh|Hinh anh|Ảnh|image)(?:\s*:\s*(.*))?\]$/i;
const TRANSFER_RE = /^\[(?:Chuyển khoản|Chuyển tiền|Chuyen khoan|transfer)\s*:\s*([^|\]]+?)\s*(?:\|\s*([^\]]*))?\]$/i;

/**
 * Xác định loại tin: chữ thường, ảnh hoặc thẻ chuyển tiền.
 * @param {string} text
 */
export function classifyMessage(text) {
  const t = text.trim();
  const img = t.match(IMAGE_RE);
  if (img) return { kind: 'image', caption: (img[1] || '').trim() };
  const tr = t.match(TRANSFER_RE);
  if (tr) return { kind: 'transfer', amount: tr[1].trim(), note: (tr[2] || '').trim() };
  return { kind: 'text', text };
}
