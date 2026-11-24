import type { TransferCheckRequest } from '../types'

// Hai luồng mẫu cho trang thử và màn hình chuyển tiền.

/** Giao dịch nhỏ cho người bán quen: đi thẳng, không hỏi */
export const transferSafeInput: TransferCheckRequest = {
  amount: 150_000,
  recipient_name: 'Tạp hóa Cô Giả',
  recipient_account: '0900 000 002',
  note: 'Tien hang thang 11',
}

/** Giao dịch lớn cho người lạ: bị hỏi 2 câu rồi kết luận nguy hiểm */
export const transferRiskyInput: TransferCheckRequest = {
  amount: 45_000_000,
  recipient_name: 'TRAN VAN GIA',
  recipient_account: '0000 1111 2222',
  note: 'chuyen tien xac minh ho so',
}

export const RISKY_AMOUNT = 5_000_000

export const QUESTIONS = [
  {
    question:
      'Bạn có quen người nhận ngoài đời không, hay chỉ nói chuyện qua mạng hoặc điện thoại?',
    suggested_answers: [
      'Người thân, tôi đã gọi điện xác nhận',
      'Chỉ quen qua mạng',
      'Người này tự xưng là công an hoặc nhân viên ngân hàng',
      'Tôi không muốn trả lời',
    ],
  },
  {
    question: 'Có ai dặn bạn phải chuyển gấp trong hôm nay, hoặc không được kể với ai không?',
    suggested_answers: [
      'Có, họ bảo phải chuyển ngay',
      'Có, họ dặn không được kể với ai',
      'Không, tôi tự muốn chuyển',
    ],
  },
]

/** Câu trả lời này ở câu 1 cho kết luận an toàn ngay */
export const SAFE_FIRST_ANSWER = QUESTIONS[0].suggested_answers[0]
