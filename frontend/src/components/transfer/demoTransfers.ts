import type { TransferCheckRequest } from '../../api/types'

type Body = Omit<TransferCheckRequest, 'case_id'>

/**
  Tình huống demo mở bằng tham số `?demo=` trên đường dẫn, để trình diễn trên sân khấu
  không phải gõ tay. Chỉ điền sẵn form, người trình diễn vẫn tự bấm "Tiếp tục".
  Mọi tên và số đều là dữ liệu giả.
*/
export const DEMO_TRANSFERS: Record<string, { notice: string; value: Body }> = {
  police: {
    notice:
      'Tình huống mẫu: người tự xưng công an bảo bạn chuyển tiền vào "tài khoản tạm giữ" để xác minh vụ án. Tên và số tài khoản đều là dữ liệu giả.',
    value: {
      amount: 45_000_000,
      recipient_name: 'TRAN VAN GIA',
      recipient_account: '0000 1111 2222',
      note: 'chuyen tien tam giu xac minh vu an',
    },
  },
}
