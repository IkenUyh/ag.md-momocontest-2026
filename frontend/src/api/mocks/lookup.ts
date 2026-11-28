// Mock cho API GET /api/lookup?q=... khi chạy VITE_USE_MOCK=true.
import { ApiError } from '../client'
import type { Case, LookupKind, LookupLinkCheck, LookupResponse, RiskLevel, ScenarioCount } from '../types'

const DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
const TLD_RE = /^(?:[a-z]{2,24}|xn--[a-z0-9-]{2,59})$/i
const PHONE_CHARS_RE = /^[+\d\s().-]+$/
const ACCOUNT_CHARS_RE = /^[0-9a-zA-Z\s-]+$/

const OFFICIAL_DOMAINS = [
  'gov.vn',
  'bocongan.gov.vn',
  'dichvucong.gov.vn',
  'vietcombank.com.vn',
  'momo.vn',
]
const SHORTENER_DOMAINS = ['bit.ly', 'tinyurl.com', 's.id', 't.co', 'rebrand.ly']
const IMPERSONATION_TOKENS = ['bocongan', 'cong-an', 'congan', 'vneid', 'vietcombank', 'momo', 'nganhang']

function normalizeAccount(v: string): string {
  const cleaned = v.replace(/\([^)]*\)/g, '')
  const norm = cleaned.replace(/[^0-9a-zA-Z]+/g, '').toLowerCase()
  return norm.length >= 4 && /\d/.test(norm) ? norm : ''
}

function normalizePhone(v: string): string {
  let digits = v.replace(/\D/g, '')
  if (digits.startsWith('0084') && digits.length >= 13) digits = `0${digits.slice(4)}`
  else if (digits.startsWith('840') && (digits.length === 12 || digits.length === 13))
    digits = digits.slice(2)
  else if (digits.startsWith('84') && (digits.length === 11 || digits.length === 12))
    digits = `0${digits.slice(2)}`
  return digits.startsWith('0') && digits.length >= 9 && digits.length <= 11 ? digits : ''
}

function normalizeDomain(u: string): string {
  const raw = u.trim()
  if (!raw) return ''
  try {
    const url = new URL(raw.includes('://') ? raw : `http://${raw}`)
    let host = url.hostname.toLowerCase().replace(/\.$/, '')
    if (host.startsWith('www.') && host.slice(4).includes('.')) host = host.slice(4)
    return host.includes('.') ? host : ''
  } catch {
    return ''
  }
}

function maskAccount(a: string): string {
  const digits = a.replace(/\D/g, '')
  return digits.length >= 4 ? `******${digits.slice(-4)}` : '******'
}

function maskPhone(p: string): string {
  const d = normalizePhone(p) || p.replace(/\D/g, '')
  return d.length >= 7 ? `${d.slice(0, 4)} *** ${d.slice(-3)}` : '***'
}

function isIpv4(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4) return false
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)
}

function isValidDomainHost(host: string): boolean {
  if (!host || !host.includes('.') || host.length > 253) return false
  const labels = host.split('.')
  if (labels.length < 2) return false
  return labels.every((l) => DOMAIN_LABEL_RE.test(l)) && TLD_RE.test(labels[labels.length - 1])
}

function parseLinkCandidate(raw: string): { norm: string; url: string } | null {
  if (!raw || /\s/.test(raw)) return null
  const hasScheme = raw.includes('://')
  if (hasScheme) {
    const scheme = raw.split('://', 1)[0].toLowerCase()
    if (scheme !== 'http' && scheme !== 'https') return null
  } else if (!raw.includes('.') || raw.startsWith('.') || raw.endsWith('.')) {
    return null
  }
  const url = hasScheme ? raw : `https://${raw}`
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '')
    if (!host) return null
    if (isIpv4(host)) return { norm: host, url }
    if (!isValidDomainHost(host)) return null
    const norm = normalizeDomain(url)
    return norm ? { norm, url } : null
  } catch {
    return null
  }
}

function detectEntity(rawQuery: string): {
  kind: LookupKind
  norm: string
  url: string | null
} {
  const raw = rawQuery.trim()
  if (!raw || raw.length > 500) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Vui lòng nhập số điện thoại, số tài khoản hoặc đường link cần tra cứu.',
      422,
    )
  }

  if (raw.includes('://') || (raw.includes('.') && !/\s/.test(raw))) {
    const parsed = parseLinkCandidate(raw)
    if (parsed) return { kind: 'link', norm: parsed.norm, url: parsed.url }
    if (raw.includes('://')) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Đường link chưa đúng định dạng http hoặc https. Bạn kiểm tra lại rồi thử nhé.',
        422,
      )
    }
  }

  if (PHONE_CHARS_RE.test(raw)) {
    const normPhone = normalizePhone(raw)
    if (normPhone && !normPhone.startsWith('00')) {
      return { kind: 'phone', norm: normPhone, url: null }
    }
  }

  if (ACCOUNT_CHARS_RE.test(raw)) {
    const compact = raw.replace(/[\s-]+/g, '')
    const digits = compact.replace(/\D/g, '').length
    if (compact.length >= 6 && compact.length <= 25 && digits >= 6) {
      const normAcc = normalizeAccount(raw)
      if (normAcc) return { kind: 'account', norm: normAcc, url: null }
    }
  }

  throw new ApiError(
    'VALIDATION_ERROR',
    'Không nhận ra số điện thoại, số tài khoản hay đường link hợp lệ. Bạn kiểm tra lại rồi thử nhé.',
    422,
  )
}

function matchesDomain(host: string, pattern: string): boolean {
  return host === pattern || host.endsWith(`.${pattern}`)
}

function mockCheckLink(url: string): LookupLinkCheck {
  const lowered = url.toLowerCase()
  const parsed = new URL(url)
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '')

  if (lowered.includes('malware')) {
    return {
      url,
      verdict: 'dangerous',
      reason: 'Google Safe Browsing cảnh báo đường link này có dấu hiệu lừa đảo hoặc mã độc.',
      source: 'google_safe_browsing',
      threat_type: 'MALWARE',
    }
  }
  if (parsed.pathname.toLowerCase().endsWith('.apk') || /\.apk(?:$|[/?&#])/i.test(lowered)) {
    return {
      url,
      verdict: 'dangerous',
      reason:
        'Link trỏ tới tệp cài đặt .apk ngoài kho ứng dụng, dễ chứa mã độc chiếm quyền điện thoại.',
      source: 'local_rules',
      threat_type: 'APK_MALWARE',
    }
  }
  if (isIpv4(host)) {
    return {
      url,
      verdict: 'dangerous',
      reason: 'Link dùng địa chỉ IP trần thay cho tên miền chính thức, thường gặp ở trang giả mạo.',
      source: 'local_rules',
      threat_type: 'IP_ADDRESS_URL',
    }
  }
  const isOfficial = OFFICIAL_DOMAINS.some((d) => matchesDomain(host, d))
  if (!isOfficial && IMPERSONATION_TOKENS.some((t) => host.includes(t) || host.replace(/-/g, '').includes(t))) {
    return {
      url,
      verdict: 'dangerous',
      reason:
        'Tên miền có dấu hiệu nhái ngân hàng, ví điện tử hoặc cơ quan nhà nước, không thuộc tên miền chính thức.',
      source: 'local_rules',
      threat_type: 'IMPERSONATION',
    }
  }
  if (SHORTENER_DOMAINS.some((d) => matchesDomain(host, d))) {
    return {
      url,
      verdict: 'suspicious',
      reason: 'Link rút gọn che mất địa chỉ trang đích, cần kiểm tra kỹ trước khi mở.',
      source: 'local_rules',
      threat_type: 'URL_SHORTENER',
    }
  }
  if (isOfficial) {
    return {
      url,
      verdict: 'safe',
      reason: 'Tên miền thuộc danh sách trang chính thức của cơ quan nhà nước, ngân hàng hoặc ví.',
      source: 'local_rules',
      threat_type: null,
    }
  }
  return {
    url,
    verdict: 'unknown',
    reason: 'Chưa xác thực được độ tin cậy của trang này. Không nhập mật khẩu hay mã OTP.',
    source: 'local_rules',
    threat_type: null,
  }
}

export function buildMockLookup(
  rawQuery: string,
  allCases: Iterable<Case>,
  transferAccountsByCase: Map<string, string[]>,
): LookupResponse {
  const { kind, norm, url } = detectEntity(rawQuery)

  // Số tài khoản mẫu 0000 1111 2222 trả 2 hồ sơ nghi vấn (giả lập dữ liệu cộng đồng ngoài hồ sơ demo)
  if (kind === 'account' && norm === '000011112222') {
    return {
      kind: 'account',
      normalized: '******2222',
      seen_in_cases: 2,
      risk_level: 'danger',
      scenarios: [
        {
          id: 'gia-danh-cong-an',
          name: 'Giả danh công an điều tra',
          count: 2,
          furthest_step: {
            index: 4,
            total: 5,
            name: 'Yêu cầu cài app, cung cấp thông tin',
          },
        },
      ],
      last_seen_at: '2026-11-27T18:30:00+07:00',
      link_check: null,
    }
  }

  // Không tính hồ sơ demo (is_demo === true), chỉ tính hồ sơ mức check/danger do người dùng tạo trong phiên
  const matchedCases: Case[] = []
  for (const c of allCases) {
    if (c.is_demo || c.risk_level === 'safe') continue
    const ents = c.analysis?.entities
    if (kind === 'account') {
      const list = [...(ents?.accounts ?? []), ...(transferAccountsByCase.get(c.id) ?? [])]
      if (list.some((a) => normalizeAccount(a) === norm)) matchedCases.push(c)
    } else if (kind === 'phone') {
      if ((ents?.phones ?? []).some((p) => normalizePhone(p) === norm)) matchedCases.push(c)
    } else if (kind === 'link') {
      if ((ents?.links ?? []).some((l) => normalizeDomain(l) === norm)) matchedCases.push(c)
    }
  }

  const buckets = new Map<string | null, ScenarioCount>()
  let risk: RiskLevel = 'safe'
  let lastSeenAt: string | null = null

  for (const c of matchedCases) {
    if (c.risk_level === 'danger') risk = 'danger'
    else if (c.risk_level === 'check' && risk === 'safe') risk = 'check'
    if (!lastSeenAt || c.updated_at > lastSeenAt) lastSeenAt = c.updated_at

    const sid = c.scenario?.id ?? null
    const name = c.scenario?.name ?? 'Chưa nhận ra kịch bản'
    const existing = buckets.get(sid) ?? { id: sid, name, count: 0, furthest_step: null }
    existing.count += 1
    if (
      c.current_step &&
      (!existing.furthest_step || c.current_step.index > existing.furthest_step.index)
    ) {
      existing.furthest_step = { ...c.current_step }
    }
    buckets.set(sid, existing)
  }

  const scenarios = [...buckets.values()].sort(
    (a, b) => b.count - a.count || Number(a.id === null) - Number(b.id === null),
  )

  const linkCheck = kind === 'link' && url ? mockCheckLink(url) : null
  if (linkCheck?.verdict === 'dangerous') risk = 'danger'
  else if (linkCheck?.verdict === 'suspicious' && risk === 'safe') risk = 'check'

  const normalized =
    kind === 'phone' ? maskPhone(norm) : kind === 'account' ? maskAccount(norm) : norm

  return {
    kind,
    normalized,
    seen_in_cases: matchedCases.length,
    risk_level: risk,
    scenarios,
    last_seen_at: lastSeenAt,
    link_check: linkCheck,
  }
}
