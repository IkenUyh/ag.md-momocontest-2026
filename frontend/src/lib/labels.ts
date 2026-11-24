import type { Channel, EvidenceKind, ScenarioRef } from '../api/types'

/** Tên kênh chỉ là chữ, không dùng logo hay màu của các ứng dụng này. */
export const CHANNEL_LABELS: Record<Channel, string> = {
  zalo: 'Zalo',
  messenger: 'Messenger',
  sms: 'Tin nhắn SMS',
  call: 'Cuộc gọi',
  other: 'Kênh khác',
}

export const CHANNELS = Object.keys(CHANNEL_LABELS) as Channel[]

export const EVIDENCE_LABELS: Record<EvidenceKind, string> = {
  image: 'Ảnh chụp',
  text: 'Văn bản',
  link: 'Đường link',
  qr: 'Mã QR',
}

/** Đổi độ tin cậy 0..1 thành lời dễ hiểu, không đưa con số phần trăm cho người dùng. */
export function confidenceText(scenario: ScenarioRef): string {
  if (scenario.confidence >= 0.8) return 'Rất giống kịch bản này'
  if (scenario.confidence >= 0.5) return 'Khá giống kịch bản này'
  return 'Có vài dấu hiệu giống kịch bản này'
}
