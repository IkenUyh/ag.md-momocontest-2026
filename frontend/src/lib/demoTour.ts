import { DEMO_CASE_ID } from '../config'

export type TourStep = {
  step: number
  to: string
  targetId: string | null
  text: string
}

export const TOUR_STEPS: TourStep[] = [
  {
    step: 1,
    to: `/cases/${DEMO_CASE_ID}`,
    targetId: null,
    text: 'Hồ sơ mẫu giả công an: xem mức rủi ro, câu đáng ngờ và bước tiếp theo AI dự đoán.',
  },
  {
    step: 2,
    to: `/cases/${DEMO_CASE_ID}`,
    targetId: 'dong-thoi-gian',
    text: 'Xem dòng thời gian bên dưới và nhãn "Dự đoán đã đúng" khi kẻ gian đi đúng bước AI đã báo.',
  },
  {
    step: 3,
    to: '/transfer?demo=police',
    targetId: null,
    text: 'Chuyển tiền mẫu đã điền sẵn: bấm "Tiếp tục", trả lời trợ lý để xem kết luận nhắc lại dự đoán.',
  },
  {
    step: 4,
    to: `/help?case=${DEMO_CASE_ID}`,
    targetId: null,
    text: 'Giờ vàng: bấm "Lập hướng dẫn và đơn tố giác", rồi bấm "Tạo link cho người thân" bên dưới.',
  },
]

const TOUR_STORAGE_KEY = 'vi_an_tam_demo_tour_step'

/** Đọc bước đang mở từ localStorage. Trả null nếu chưa bật hoặc trình duyệt chặn lưu. */
export function readTourStep(): number | null {
  try {
    const raw = window.localStorage.getItem(TOUR_STORAGE_KEY)
    if (!raw) return null
    const parsed = Number.parseInt(raw, 10)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > TOUR_STEPS.length) return null
    return parsed
  } catch {
    return null
  }
}

/** Lưu hoặc xóa bước hướng dẫn trong localStorage. Lỗi lưu trữ được bỏ qua để app vẫn chạy. */
export function writeTourStep(step: number | null): void {
  try {
    if (step === null) window.localStorage.removeItem(TOUR_STORAGE_KEY)
    else window.localStorage.setItem(TOUR_STORAGE_KEY, String(step))
  } catch {
    // Trình duyệt có thể chặn localStorage ở chế độ riêng tư
  }
}
