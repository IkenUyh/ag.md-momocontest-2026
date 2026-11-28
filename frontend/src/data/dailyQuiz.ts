export type DailyQuizItem = {
  id: string
  scenarioId: string
  scenarioName: string
  question: string
  options: [string, string, string]
  correctIndex: 0 | 1 | 2
  explanation: string
}

export const DAILY_QUIZZES: DailyQuizItem[] = [
  {
    id: 'quiz-cong-an',
    scenarioId: 'gia-danh-cong-an',
    scenarioName: 'Giả danh công an điều tra',
    question:
      'Người tự xưng cán bộ công an gọi video báo bạn dính vụ án rửa tiền, dặn giữ bí mật và yêu cầu chuyển tiền vào "tài khoản tạm giữ". Bạn nên làm gì?',
    options: [
      'Chuyển thử một khoản nhỏ trước để chứng minh mình vô tội',
      'Cúp máy, kể ngay với người thân và đến công an phường hỏi trực tiếp',
      'Cài ứng dụng theo link họ gửi để làm biên bản khai báo online',
    ],
    correctIndex: 1,
    explanation:
      'Công an không điều tra qua điện thoại hay gọi video, không bắt giữ bí mật với gia đình và không bao giờ yêu cầu chuyển tiền vào tài khoản tạm giữ.',
  },
  {
    id: 'quiz-dau-tu',
    scenarioId: 'dau-tu-sinh-loi',
    scenarioName: 'Lừa đầu tư sinh lời cao',
    question:
      'Bạn nạp tiền vào một sàn đầu tư, ban đầu rút được lãi nhỏ, sau đó hệ thống báo tài khoản bị đóng băng và đòi nộp thêm phí mở khóa. Đây là dấu hiệu gì?',
    options: [
      'Thủ tục kiểm tra thuế bình thường của sàn tài chính lớn',
      'Sàn cần xác minh số tài khoản ngân hàng trước khi trả lãi',
      'Cái bẫy chi phí chìm của lừa đầu tư, càng nộp thêm càng mất nhiều',
    ],
    correctIndex: 2,
    explanation:
      'Nơi đầu tư hợp pháp trừ phí trực tiếp vào số dư. Khi sàn bắt bạn chuyển thêm tiền mới cho rút thì đó là chiêu lừa khóa rút để vắt thêm tiền.',
  },
  {
    id: 'quiz-hoan-tien',
    scenarioId: 'hoan-tien-don-hang-ao',
    scenarioName: 'Hoàn tiền hoặc đơn hàng ảo',
    question:
      'Người tự xưng nhân viên sàn mua sắm gọi báo đơn hàng của bạn bị nhập nhầm sang gói hội viên mất phí hằng tháng và gửi link hủy qua Zalo. Bạn xử lý thế nào?',
    options: [
      'Tự mở ứng dụng mua sắm chính thức để kiểm tra đơn, không bấm link lạ',
      'Bấm ngay link họ gửi và nhập mã OTP ngân hàng để kịp hủy gói',
      'Bật chia sẻ màn hình điện thoại cho họ hướng dẫn từng bước',
    ],
    correctIndex: 0,
    explanation:
      'Kẻ gian dùng thông tin đơn hàng bị lộ để gây hoảng loạn và kéo bạn ra khỏi ứng dụng chính thức sang link giả lấy mã OTP.',
  },
  {
    id: 'quiz-muon-tien',
    scenarioId: 'muon-tien-nguoi-quen',
    scenarioName: 'Mượn tiền bằng tài khoản người quen bị chiếm',
    question:
      'Tài khoản mạng xã hội của người thân bất ngờ nhắn hỏi vay tiền gấp, lấy cớ đang ở bệnh viện ồn nên không nghe máy và đưa số tài khoản tên người lạ. Cách kiểm chứng an toàn nhất là gì?',
    options: [
      'Chuyển ngay vì đúng ảnh đại diện và tên tài khoản của người thân',
      'Xin gọi video 3 giây xem mặt rồi chuyển khoản luôn',
      'Chủ động gọi lại vào số điện thoại cũ đã lưu trong danh bạ để xác nhận',
    ],
    correctIndex: 2,
    explanation:
      'Tài khoản mạng xã hội có thể bị chiếm hoặc giả mạo, còn cuộc gọi video vài giây dễ dùng deepfake cắt ghép. Gọi thẳng số điện thoại cũ là cách chắc chắn nhất.',
  },
  {
    id: 'quiz-tinh-cam',
    scenarioId: 'tinh-cam-qua-mang',
    scenarioName: 'Tình cảm qua mạng',
    question:
      'Người quen qua mạng báo gửi thùng quà giá trị lớn từ nước ngoài về, sau đó có người xưng nhân viên hải quan gọi bắt nộp phí thông quan vào tài khoản cá nhân. Điều nào đúng?',
    options: [
      'Nộp sớm phí thông quan để nhận được quà ngoại tệ bên trong',
      'Đây là chiêu lừa tình cảm kết hợp giả danh hải quan, tuyệt đối không chuyển tiền',
      'Giữ bí mật với gia đình cho đến khi nhận được kiện hàng',
    ],
    correctIndex: 1,
    explanation:
      'Cơ quan hải quan không thu thuế hay phí thông quan qua tài khoản ngân hàng mang tên cá nhân và không có kiện quà ngoại tệ gửi miễn phí như vậy.',
  },
  {
    id: 'quiz-trung-thuong',
    scenarioId: 'trung-thuong',
    scenarioName: 'Trúng thưởng',
    question:
      'Tin nhắn báo bạn trúng thưởng điện thoại và tiền mặt dù bạn chưa từng tham gia quay số, kèm yêu cầu chuyển trước tiền thuế 10% vào tài khoản cá nhân. Bạn cần làm gì?',
    options: [
      'Không chuyển tiền trước, tự kiểm tra trên website hoặc tổng đài chính thức của nhãn hàng',
      'Chuyển trước phí hồ sơ nhỏ để giữ suất nhận thưởng trong ngày',
      'Chụp ảnh căn cước công dân hai mặt gửi qua trang web họ đưa',
    ],
    correctIndex: 0,
    explanation:
      'Thông báo trúng thưởng bất ngờ bắt nộp trước thuế, phí vận chuyển hay phí hồ sơ vào tài khoản cá nhân đều là chiêu lừa đảo.',
  },
  {
    id: 'quiz-viec-nhe',
    scenarioId: 'viec-nhe-luong-cao',
    scenarioName: 'Việc nhẹ lương cao',
    question:
      'Công việc cộng tác viên online lúc đầu trả vài chục nghìn hoa hồng thật khi thả tim sản phẩm, sau đó yêu cầu bạn nạp trước vài triệu để làm nhiệm vụ hưởng chiết khấu 30%. Đây là dấu hiệu gì?',
    options: [
      'Chính sách đặt cọc bảo đảm uy tín khi làm việc từ xa',
      'Bẫy việc nhẹ lương cao, cho ăn thưởng nhỏ rồi dụ nạp tiền lớn để chiếm đoạt',
      'Hình thức thử việc phổ biến của các sàn thương mại điện tử',
    ],
    correctIndex: 1,
    explanation:
      'Không có công việc hợp pháp nào bắt người lao động nạp tiền túi trước mới được trả lương hoặc hoa hồng.',
  },
]

const QUIZ_STORAGE_KEY = 'vi_an_tam_daily_quiz'

export type StoredQuizResult = {
  dateKey: string
  questionId: string
  selectedIndex: number
}

/** Ngày hiện tại theo giờ thiết bị, dạng YYYY-MM-DD. */
export function getTodayKey(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Chọn đều 1 câu đố theo ngày trong danh sách 7 câu. */
export function getTodayQuiz(now = new Date()): DailyQuizItem {
  const utcDay = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000,
  )
  const idx = ((utcDay % DAILY_QUIZZES.length) + DAILY_QUIZZES.length) % DAILY_QUIZZES.length
  return DAILY_QUIZZES[idx]
}

/** Đọc kết quả câu đố của ngày hôm nay từ localStorage, bọc try/catch. */
export function readQuizResult(dateKey: string, questionId: string): StoredQuizResult | null {
  try {
    const raw = window.localStorage.getItem(QUIZ_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredQuizResult>
    if (
      parsed.dateKey === dateKey &&
      parsed.questionId === questionId &&
      typeof parsed.selectedIndex === 'number' &&
      parsed.selectedIndex >= 0 &&
      parsed.selectedIndex <= 2
    ) {
      return parsed as StoredQuizResult
    }
    return null
  } catch {
    return null
  }
}

/** Lưu kết quả trả lời câu đố hôm nay vào localStorage, bọc try/catch. */
export function writeQuizResult(
  dateKey: string,
  questionId: string,
  selectedIndex: number,
): void {
  try {
    const payload: StoredQuizResult = { dateKey, questionId, selectedIndex }
    window.localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage
  }
}
