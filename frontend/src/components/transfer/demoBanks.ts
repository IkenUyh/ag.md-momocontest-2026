export interface DemoBank {
  /** Mã viết tắt hiển thị trong vòng tròn (không dùng tên ngân hàng thật) */
  code: string
  /** Tên ngân hàng chung hiển thị bên dưới vòng tròn */
  name: string
  /** Mã BIN giả lập dùng để khớp với VietQR */
  bin: string
  colorFrom: string
  colorTo: string
}

export const DEMO_BANKS: DemoBank[] = [
  {
    code: 'NH A',
    name: 'Ngân hàng A',
    bin: '970401',
    colorFrom: '#1d5fb4',
    colorTo: '#144382',
  },
  {
    code: 'NH B',
    name: 'Ngân hàng B',
    bin: '970402',
    colorFrom: '#157f5c',
    colorTo: '#0f5c43',
  },
  {
    code: 'NH C',
    name: 'Ngân hàng C',
    bin: '970403',
    colorFrom: '#5a3ec8',
    colorTo: '#3f2896',
  },
  {
    code: 'NH D',
    name: 'Ngân hàng D',
    bin: '970404',
    colorFrom: '#b8500b',
    colorTo: '#8a3b06',
  },
  {
    code: 'NH E',
    name: 'Ngân hàng E',
    bin: '970405',
    colorFrom: '#b8254f',
    colorTo: '#871939',
  },
  {
    code: 'NH F',
    name: 'Ngân hàng F',
    bin: '970406',
    colorFrom: '#354866',
    colorTo: '#223047',
  },
]

export function findDemoBankByBin(bin?: string | null): DemoBank {
  const clean = bin?.trim()
  if (clean) {
    const matched = DEMO_BANKS.find((b) => b.bin === clean)
    if (matched) return matched
    return {
      code: 'NH',
      name: `Ngân hàng (${clean})`,
      bin: clean,
      colorFrom: '#1d5fb4',
      colorTo: '#144382',
    }
  }
  return DEMO_BANKS[0]
}

export interface QuickRecipient {
  id: string
  name: string
  account: string
  channel: 'wallet' | 'bank'
  bankBin?: string
  initials: string
  subtitle: string
  avatarBg: string
  isDemoCase?: boolean
}

/** 3 người nhận giả để chọn chuyển nhanh, trong đó có tài khoản của hồ sơ mẫu (0000 1111 2222). */
export const QUICK_RECIPIENTS: QuickRecipient[] = [
  {
    id: 'tran-van-gia',
    name: 'TRAN VAN GIA',
    account: '0000 1111 2222',
    channel: 'bank',
    bankBin: '970401',
    initials: 'TG',
    subtitle: 'Hồ sơ mẫu',
    avatarBg: '#c62828',
    isDemoCase: true,
  },
  {
    id: 'tap-hoa-co-gia',
    name: 'Tạp hóa Cô Giả',
    account: '0900 000 002',
    channel: 'wallet',
    initials: 'CG',
    subtitle: 'Ví khác',
    avatarBg: '#d4136f',
  },
  {
    id: 'nguyen-minh-gia',
    name: 'Nguyễn Minh Giả',
    account: '0000 2222 3333',
    channel: 'bank',
    bankBin: '970402',
    initials: 'MG',
    subtitle: 'Ngân hàng B',
    avatarBg: '#157f5c',
  },
]

export const AMOUNT_CHIPS = [100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000]

export const NOTE_MAX_LENGTH = 70

/** Lời nhắn mặc định theo tên tài khoản demo ("Người dùng demo" ở tab Tôi). */
export const DEFAULT_TRANSFER_NOTE = 'NGUOI DUNG DEMO chuyen tien'
