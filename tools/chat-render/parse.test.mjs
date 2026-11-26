import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyMessage, parseChat } from './src/parse.mjs';
import { formatText } from './src/html.mjs';

test('đọc phần đầu và tin nhắn', () => {
  const { meta, items, warnings } = parseChat(
    '﻿style: sms-like\r\ncontact: Chị Lan\r\ntime: 08:05\r\nstatusbar: off\r\n---\r\ndate: Hôm nay\r\nother 08:01: Chào em\r\nme: Dạ\r\n',
  );
  assert.equal(meta.style, 'sms-like');
  assert.equal(meta.contact, 'Chị Lan');
  assert.equal(meta.time, '08:05');
  assert.equal(meta.statusbar, false);
  assert.deepEqual(items, [
    { type: 'date', text: 'Hôm nay' },
    { type: 'msg', from: 'other', time: '08:01', text: 'Chào em' },
    { type: 'msg', from: 'me', time: null, text: 'Dạ' },
  ]);
  assert.deepEqual(warnings, []);
});

test('dòng không có tiền tố nối vào tin trước', () => {
  const { items } = parseChat('---\nother: Dòng một\nDòng hai\n\nDòng ba');
  assert.equal(items[0].text, 'Dòng một\nDòng hai\nDòng ba');
});

test('cảnh báo kiểu lạ và dòng mồ côi, vẫn chạy tiếp', () => {
  const { meta, warnings } = parseChat('style: abc\n---\nxin chào\nme: hi');
  assert.equal(meta.style, 'zalo-like');
  assert.equal(warnings.length, 2);
});

test('nhận tin ảnh và thẻ chuyển tiền', () => {
  assert.deepEqual(classifyMessage('[Hình ảnh]'), { kind: 'image', caption: '' });
  assert.deepEqual(classifyMessage('[Hình ảnh: biên lai]'), { kind: 'image', caption: 'biên lai' });
  assert.deepEqual(classifyMessage('[Chuyển khoản: 2.000.000đ | Phí hồ sơ]'), {
    kind: 'transfer',
    amount: '2.000.000đ',
    note: 'Phí hồ sơ',
  });
  assert.equal(classifyMessage('xem [Hình ảnh] nhé').kind, 'text');
});

test('tô link, giữ số tiền liền một khối, thoát HTML', () => {
  const html = formatText('Vào http://a.example/x?y=1, nạp 1.500.000đ <b>');
  assert.match(html, /<span class="link">http:\/\/a\.example\/x\?y=1<\/span>,/);
  assert.match(html, /<span class="amount">1\.500\.000đ<\/span>/);
  assert.match(html, /&lt;b&gt;/);
  assert.match(formatText('qua-tang.example nha'), /<span class="link">qua-tang\.example<\/span>/);
  assert.doesNotMatch(formatText('Số 1.5 thôi'), /class="link"/);
});
