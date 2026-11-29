// Dữ liệu giả cho chế độ VITE_USE_MOCK=true.
// Mọi tên, số điện thoại, số tài khoản, tên miền đều bịa và cố ý trông giả
// (họ "Giả", số 0900 000 00x, tài khoản 0000 1111 2222, tên miền .example).

import type { Analysis, Case, ScenarioRef, StepRef, TimelineItem } from '../types'

export function emptyAnalysis(): Analysis {
  return {
    messages: [],
    entities: { amounts: [], accounts: [], links: [], phones: [] },
    scenario: null,
    current_step: null,
    next_step_prediction: null,
    flagged_sentences: [],
    risk_level: 'safe',
    advice: [],
    verification_question: null,
    link_checks: [],
    analysis_source: 'primary',
  }
}

export function analysis(partial: Partial<Analysis>): Analysis {
  return { ...emptyAnalysis(), ...partial }
}

// ---------- Kịch bản (tên bước khớp ai/scenarios/*.json) ----------

export const POLICE_STEPS = [
  'Liên lạc, tự xưng cơ quan chức năng',
  'Báo nạn nhân dính vụ án',
  'Đe dọa, ép giữ bí mật',
  'Yêu cầu cài app, cung cấp thông tin',
  'Đòi chuyển tiền vào tài khoản tạm giữ',
]

export const INVEST_STEPS = [
  'Làm quen, tạo thiện cảm',
  'Mời vào nhóm đầu tư',
  'Cho thắng nhỏ, rút được tiền',
  'Đòi nạp thêm mới cho rút',
  'Chặn liên lạc, biến mất',
]

export function policeScenario(confidence: number): ScenarioRef {
  return { id: 'gia-danh-cong-an', name: 'Giả danh công an điều tra', confidence }
}

export function investScenario(confidence: number): ScenarioRef {
  return { id: 'dau-tu-sinh-loi', name: 'Lừa đầu tư sinh lời cao', confidence }
}

function step(steps: string[], index: number): StepRef {
  return { index, total: steps.length, name: steps[index - 1] }
}

// ---------- Hồ sơ 1: giả công an, đang ở bước 4/5, có 2 bằng chứng ----------

const police1 = analysis({
  messages: [
    {
      sender: 'other',
      text: 'Tôi là Đại úy Trần Văn Giả, Phòng Cảnh sát Hình sự. Số điện thoại 0900 000 001 của bà đang liên quan đến một đường dây rửa tiền.',
    },
    { sender: 'me', text: 'Tôi không biết gì về chuyện này cả.' },
    {
      sender: 'other',
      text: 'Bà kết bạn Zalo với tôi để nhận giấy triệu tập. Nếu không hợp tác, bà sẽ bị bắt tạm giam.',
    },
  ],
  entities: { amounts: [], accounts: [], links: [], phones: ['0900 000 001'] },
  scenario: policeScenario(0.72),
  current_step: step(POLICE_STEPS, 2),
  next_step_prediction: 'Đe dọa, ép giữ bí mật, dặn tuyệt đối không kể với người nhà.',
  flagged_sentences: [
    {
      quote: 'Số điện thoại 0900 000 001 của bà đang liên quan đến một đường dây rửa tiền.',
      tactic: 'Giả danh cơ quan chức năng',
      explanation:
        'Công an không báo tin vụ án qua điện thoại cho người lạ. Họ mời lên trụ sở bằng giấy mời chính thức.',
    },
    {
      quote: 'Nếu không hợp tác, bà sẽ bị bắt tạm giam.',
      tactic: 'Đe dọa, gây hoảng sợ',
      explanation: 'Câu dọa bắt khiến người nghe sợ và làm theo mà không kịp suy nghĩ.',
    },
  ],
  risk_level: 'danger',
  advice: [
    'Công an không làm việc qua Zalo và không gửi giấy triệu tập qua tin nhắn.',
    'Bà có thể gọi thẳng đến công an phường nơi mình ở để hỏi lại.',
  ],
  verification_question:
    'Anh cho tôi xin đơn vị công tác, tôi sẽ tự đến trụ sở công an phường để làm việc trực tiếp.',
})

const police2 = analysis({
  messages: [
    {
      sender: 'other',
      text: 'Đây là lệnh bắt tạm giam của Viện kiểm sát. [ảnh văn bản có con dấu đỏ]',
    },
    {
      sender: 'other',
      text: 'Vụ án đang điều tra bí mật. Tuyệt đối không được kể với người nhà, kể cả con cái. Tiết lộ ra sẽ bị xử lý tội làm lộ bí mật nhà nước.',
    },
    { sender: 'me', text: 'Vậy giờ tôi phải làm gì?' },
    {
      sender: 'other',
      text: 'Bà cài ứng dụng theo link này để khai báo: http://bocongan-xacminh.example/khai-bao',
    },
  ],
  entities: {
    amounts: [],
    accounts: [],
    links: ['http://bocongan-xacminh.example/khai-bao'],
    phones: [],
  },
  scenario: policeScenario(0.91),
  current_step: step(POLICE_STEPS, 4),
  next_step_prediction:
    'Kẻ gian sẽ đòi bạn chuyển tiền vào một "tài khoản tạm giữ" để chứng minh trong sạch, hứa trả lại sau khi điều tra xong.',
  flagged_sentences: [
    {
      quote: 'Tuyệt đối không được kể với người nhà, kể cả con cái.',
      tactic: 'Cô lập nạn nhân',
      explanation:
        'Kẻ gian sợ người nhà phát hiện nên bắt giữ bí mật. Cơ quan thật không cấm bà kể với gia đình.',
    },
    {
      quote: 'Bà cài ứng dụng theo link này để khai báo',
      tactic: 'Dụ cài ứng dụng chiếm quyền điều khiển',
      explanation:
        'Ứng dụng lạ có thể đọc tin nhắn, lấy mã OTP và điều khiển điện thoại để rút tiền.',
    },
  ],
  risk_level: 'danger',
  advice: [
    'Không cài ứng dụng từ link lạ, không đọc mã OTP cho bất kỳ ai.',
    'Kể ngay với người thân. Kẻ gian dặn giữ bí mật chính vì sợ điều này.',
  ],
  verification_question:
    'Anh gửi giấy mời có số công văn, tôi sẽ mang đến công an phường đối chiếu trước đã.',
  link_checks: [
    {
      url: 'http://bocongan-xacminh.example/khai-bao',
      verdict: 'dangerous',
      reason:
        'Tên miền không phải của cơ quan nhà nước (.gov.vn) và trang bắt cài ứng dụng ngoài kho chính thức.',
    },
  ],
})

const policeAggregate = analysis({
  messages: [...police1.messages, ...police2.messages],
  entities: {
    amounts: [],
    accounts: [],
    links: police2.entities.links,
    phones: police1.entities.phones,
  },
  scenario: policeScenario(0.91),
  current_step: step(POLICE_STEPS, 4),
  next_step_prediction: police2.next_step_prediction,
  flagged_sentences: [...police1.flagged_sentences, ...police2.flagged_sentences],
  risk_level: 'danger',
  advice: [
    'Đây rất giống kịch bản giả danh công an. Bà đừng chuyển tiền cho người này.',
    'Công an không làm việc qua Zalo và không gửi giấy triệu tập qua tin nhắn.',
    'Không cài ứng dụng từ link lạ, không đọc mã OTP cho bất kỳ ai.',
    'Kể ngay với người thân. Kẻ gian dặn giữ bí mật chính vì sợ điều này.',
  ],
  verification_question: police2.verification_question,
  link_checks: police2.link_checks,
})

const policeStepByMessage = [1, null, 2, 2, 3, null, 4]

function timelineOf(
  evidenceIds: string[],
  analyses: Analysis[],
  stepByMessage: (number | null)[],
  sentAt: (string | null)[] = [],
): TimelineItem[] {
  const items: TimelineItem[] = []
  analyses.forEach((a, ei) => {
    const flaggedQuotes = a.flagged_sentences.map((f) => f.quote)
    a.messages.forEach((m) => {
      const i = items.length
      items.push({
        evidence_id: evidenceIds[ei],
        sender: m.sender,
        text: m.text,
        sent_at: sentAt[i] ?? null,
        step_index: stepByMessage[i] ?? null,
        flagged: flaggedQuotes.some((q) => m.text.includes(q)),
      })
    })
  })
  return items
}

export const casePolice: Case = {
  id: 'demo-cong-an',
  title: 'Người tự xưng công an',
  channel: 'zalo',
  created_at: '2026-11-23T09:10:00+07:00',
  updated_at: '2026-11-23T10:06:00+07:00',
  risk_level: 'danger',
  scenario: policeScenario(0.91),
  current_step: step(POLICE_STEPS, 4),
  is_demo: true,
  evidence: [
    {
      id: 'ev-cong-an-1',
      kind: 'text',
      created_at: '2026-11-23T09:12:00+07:00',
      preview: 'Tôi là Đại úy Trần Văn Giả, Phòng Cảnh sát Hình sự…',
      image_stored: false,
      analysis: police1,
    },
    {
      id: 'ev-cong-an-2',
      kind: 'image',
      created_at: '2026-11-23T10:05:00+07:00',
      preview: '/mock/chat-cong-an.svg',
      image_stored: true,
      analysis: police2,
    },
  ],
  analysis: policeAggregate,
  timeline: timelineOf(['ev-cong-an-1', 'ev-cong-an-2'], [police1, police2], policeStepByMessage, [
    '2026-11-23T08:55:00+07:00',
    '2026-11-23T08:56:00+07:00',
    '2026-11-23T08:58:00+07:00',
  ]),
  predictions: [
    {
      text: police2.next_step_prediction ?? '',
      created_at: '2026-11-23T10:05:00+07:00',
      status: 'pending',
      confirmed_at: null,
      confirmed_by_evidence_id: null,
    },
    {
      text: 'Đe dọa, ép giữ bí mật, dặn tuyệt đối không kể với người nhà.',
      created_at: '2026-11-23T09:12:00+07:00',
      status: 'confirmed',
      confirmed_at: '2026-11-23T10:05:00+07:00',
      confirmed_by_evidence_id: 'ev-cong-an-2',
    },
  ],
}

// ---------- Hồ sơ 2: lừa đầu tư kéo dài nhiều ngày ----------

const INVEST_ACCOUNT = '0000 1111 2222 (Ngân hàng Giả Lập)'

const invest1 = analysis({
  messages: [
    {
      sender: 'other',
      text: 'Chào anh, em là Lê Thị Giả, thấy anh trong nhóm cây cảnh nên kết bạn ạ.',
    },
    { sender: 'me', text: 'Chào em.' },
    {
      sender: 'other',
      text: 'Dạo này em có chơi đầu tư, tháng nào cũng lời thêm vài triệu, nhàn lắm anh.',
    },
  ],
  scenario: investScenario(0.35),
  current_step: step(INVEST_STEPS, 1),
  next_step_prediction: 'Người này sẽ rủ bạn vào một nhóm hoặc ứng dụng đầu tư.',
  flagged_sentences: [
    {
      quote: 'tháng nào cũng lời thêm vài triệu, nhàn lắm anh',
      tactic: 'Khoe lợi nhuận dễ dàng',
      explanation: 'Người lạ chủ động khoe tiền lời là cách mở đầu thường gặp của lừa đầu tư.',
    },
  ],
  risk_level: 'check',
  advice: ['Cẩn thận với người lạ chủ động kết bạn rồi nói chuyện kiếm tiền.'],
  verification_question: 'Em đầu tư qua công ty nào, có giấy phép ở đâu để anh tự tra?',
})

const invest2 = analysis({
  messages: [
    {
      sender: 'other',
      text: 'Anh vào nhóm "Tài Chính Thông Minh" với em nhé, có thầy hướng dẫn: http://taichinh-vip.example/moi',
    },
    { sender: 'other', text: 'Nạp thử 500.000đ thôi anh, thầy cam kết lãi 30% mỗi tuần.' },
  ],
  entities: {
    amounts: [500000],
    accounts: [],
    links: ['http://taichinh-vip.example/moi'],
    phones: [],
  },
  scenario: investScenario(0.68),
  current_step: step(INVEST_STEPS, 2),
  next_step_prediction: 'Sau lần nạp đầu, bạn sẽ được cho rút một khoản lời nhỏ để tin tưởng.',
  flagged_sentences: [
    {
      quote: 'thầy cam kết lãi 30% mỗi tuần',
      tactic: 'Hứa lợi nhuận phi lý',
      explanation: 'Không có kênh đầu tư hợp pháp nào cam kết lãi 30% mỗi tuần.',
    },
  ],
  risk_level: 'danger',
  advice: ['Không nạp tiền vào ứng dụng hoặc trang web chưa được cấp phép.'],
  verification_question: 'Thầy đó có chứng chỉ hành nghề chứng khoán không, số chứng chỉ là gì?',
  link_checks: [
    {
      url: 'http://taichinh-vip.example/moi',
      verdict: 'suspicious',
      reason: 'Tên miền mới lập, không thuộc công ty chứng khoán hay quỹ đầu tư nào đã cấp phép.',
    },
  ],
})

const invest3 = analysis({
  messages: [
    { sender: 'other', text: 'Chúc mừng anh, tài khoản đã lãi 150.000đ, anh rút về thử đi.' },
    { sender: 'me', text: 'Rút được thật này, hay quá.' },
    { sender: 'other', text: 'Đợt này thầy mở gói VIP 2.000.000đ, lãi gấp đôi, chỉ còn 3 suất.' },
  ],
  entities: { amounts: [150000, 2000000], accounts: [], links: [], phones: [] },
  scenario: investScenario(0.84),
  current_step: step(INVEST_STEPS, 3),
  next_step_prediction: 'Kẻ gian sẽ đòi nạp số tiền lớn hơn và bắt đầu không cho rút.',
  flagged_sentences: [
    {
      quote: 'chỉ còn 3 suất',
      tactic: 'Tạo khan hiếm, giục quyết nhanh',
      explanation: 'Giới hạn suất để anh vội nạp tiền mà không kịp hỏi ai.',
    },
  ],
  risk_level: 'danger',
  advice: ['Rút được khoản nhỏ không chứng minh nơi này uy tín. Đây là bước để anh nạp nhiều hơn.'],
  verification_question: null,
})

const invest4 = analysis({
  messages: [
    { sender: 'me', text: 'Sao anh bấm rút 2.800.000đ mà báo lỗi?' },
    {
      sender: 'other',
      text: 'Tài khoản anh bị đóng băng do sai lệnh. Anh nộp phí mở khóa 30.000.000đ vào số 0000 1111 2222 Ngân hàng Giả Lập, chủ tài khoản NGUYEN VAN GIA, thì rút được cả gốc lẫn lãi.',
    },
    { sender: 'other', text: 'Trong hôm nay mà không nộp thì mất hết tiền đó anh.' },
  ],
  entities: { amounts: [2800000, 30000000], accounts: [INVEST_ACCOUNT], links: [], phones: [] },
  scenario: investScenario(0.95),
  current_step: step(INVEST_STEPS, 4),
  next_step_prediction:
    'Nếu anh nộp, kẻ gian sẽ tiếp tục nghĩ ra phí khác (thuế, phí bảo hiểm) rồi chặn liên lạc.',
  flagged_sentences: [
    {
      quote: 'Anh nộp phí mở khóa 30.000.000đ',
      tactic: 'Đòi phí để rút tiền',
      explanation: 'Nơi đầu tư thật trừ phí vào số dư, không bắt nộp thêm tiền mới cho rút.',
    },
    {
      quote: 'Trong hôm nay mà không nộp thì mất hết tiền đó anh.',
      tactic: 'Giục gấp, dọa mất tiền',
      explanation: 'Hạn chót gấp khiến anh quyết định vội vàng.',
    },
  ],
  risk_level: 'danger',
  advice: [
    'Đừng nộp thêm tiền. Số tiền đã nạp nhiều khả năng không rút được.',
    'Giữ lại toàn bộ tin nhắn và biên lai chuyển tiền để trình báo.',
  ],
  verification_question:
    'Cho anh xin tên công ty và mã số doanh nghiệp để anh tra trên cổng thông tin quốc gia.',
})

const investAnalyses = [invest1, invest2, invest3, invest4]
const investEvidenceIds = ['ev-dau-tu-1', 'ev-dau-tu-2', 'ev-dau-tu-3', 'ev-dau-tu-4']

export const caseInvest: Case = {
  id: 'demo-dau-tu',
  title: 'Nhóm đầu tư lãi cao',
  channel: 'messenger',
  created_at: '2026-11-15T20:30:00+07:00',
  updated_at: '2026-11-22T21:40:00+07:00',
  risk_level: 'danger',
  scenario: investScenario(0.95),
  current_step: step(INVEST_STEPS, 4),
  is_demo: true,
  evidence: [
    {
      id: investEvidenceIds[0],
      kind: 'text',
      created_at: '2026-11-15T20:31:00+07:00',
      preview: 'Chào anh, em là Lê Thị Giả, thấy anh trong nhóm cây cảnh…',
      image_stored: false,
      analysis: invest1,
    },
    {
      id: investEvidenceIds[1],
      kind: 'link',
      created_at: '2026-11-17T19:05:00+07:00',
      preview: 'http://taichinh-vip.example/moi',
      image_stored: false,
      analysis: invest2,
    },
    {
      id: investEvidenceIds[2],
      kind: 'image',
      created_at: '2026-11-19T08:20:00+07:00',
      preview: null,
      image_stored: false,
      analysis: invest3,
    },
    {
      id: investEvidenceIds[3],
      kind: 'image',
      created_at: '2026-11-22T21:40:00+07:00',
      preview: null,
      image_stored: false,
      analysis: invest4,
    },
  ],
  analysis: analysis({
    messages: investAnalyses.flatMap((a) => a.messages),
    entities: {
      amounts: [500000, 150000, 2000000, 2800000, 30000000],
      accounts: [INVEST_ACCOUNT],
      links: ['http://taichinh-vip.example/moi'],
      phones: [],
    },
    scenario: investScenario(0.95),
    current_step: step(INVEST_STEPS, 4),
    next_step_prediction: invest4.next_step_prediction,
    flagged_sentences: investAnalyses.flatMap((a) => a.flagged_sentences),
    risk_level: 'danger',
    advice: [
      'Đây là kịch bản lừa đầu tư điển hình, đã đến bước đòi tiền để rút.',
      ...invest4.advice,
      'Không tin ai nhận "lấy lại tiền giúp" nếu phải trả phí trước.',
    ],
    verification_question: invest4.verification_question,
    link_checks: invest2.link_checks,
  }),
  timeline: timelineOf(
    investEvidenceIds,
    investAnalyses,
    [1, 1, 1, 2, 2, 3, 3, 3, null, 4, 4],
    [
      '2026-11-15T20:10:00+07:00',
      '2026-11-15T20:12:00+07:00',
      '2026-11-15T20:15:00+07:00',
      '2026-11-17T18:50:00+07:00',
      '2026-11-17T18:52:00+07:00',
      '2026-11-19T08:00:00+07:00',
      '2026-11-19T08:05:00+07:00',
      '2026-11-19T08:07:00+07:00',
      '2026-11-22T21:20:00+07:00',
      '2026-11-22T21:25:00+07:00',
      '2026-11-22T21:26:00+07:00',
    ],
  ),
  predictions: [
    {
      text: invest4.next_step_prediction ?? '',
      created_at: '2026-11-22T21:40:00+07:00',
      status: 'pending',
      confirmed_at: null,
      confirmed_by_evidence_id: null,
    },
    {
      text: invest3.next_step_prediction ?? '',
      created_at: '2026-11-19T08:20:00+07:00',
      status: 'confirmed',
      confirmed_at: '2026-11-22T21:40:00+07:00',
      confirmed_by_evidence_id: 'ev-dau-tu-4',
    },
    {
      text: invest2.next_step_prediction ?? '',
      created_at: '2026-11-17T19:05:00+07:00',
      status: 'confirmed',
      confirmed_at: '2026-11-19T08:20:00+07:00',
      confirmed_by_evidence_id: 'ev-dau-tu-3',
    },
    {
      text: invest1.next_step_prediction ?? '',
      created_at: '2026-11-15T20:31:00+07:00',
      status: 'confirmed',
      confirmed_at: '2026-11-17T19:05:00+07:00',
      confirmed_by_evidence_id: 'ev-dau-tu-2',
    },
  ],
}

// ---------- Hồ sơ 3: tin nhắn bình thường, an toàn ----------

export const safeTextAnalysis = analysis({
  messages: [
    {
      sender: 'other',
      text: 'Tối nay cả nhà qua ăn cơm nhé, nhớ mang theo hộp bánh hôm trước.',
    },
    { sender: 'me', text: 'Dạ, khoảng 7 giờ con qua.' },
  ],
  risk_level: 'safe',
  advice: [
    'Chưa thấy dấu hiệu lừa đảo trong đoạn tin nhắn này.',
    'Nếu sau này người gửi hỏi vay tiền gấp, bạn hãy gọi điện trực tiếp để xác nhận.',
  ],
})

export const caseSafe: Case = {
  id: 'demo-an-toan',
  title: 'Tin nhắn của chị họ',
  channel: 'sms',
  created_at: '2026-11-24T16:00:00+07:00',
  updated_at: '2026-11-24T16:01:00+07:00',
  risk_level: 'safe',
  scenario: null,
  current_step: null,
  is_demo: true,
  evidence: [
    {
      id: 'ev-an-toan-1',
      kind: 'text',
      created_at: '2026-11-24T16:01:00+07:00',
      preview: 'Tối nay cả nhà qua ăn cơm nhé…',
      image_stored: false,
      analysis: safeTextAnalysis,
    },
  ],
  analysis: safeTextAnalysis,
  timeline: timelineOf(['ev-an-toan-1'], [safeTextAnalysis], [null, null]),
  predictions: [],
}

export const initialCases: Case[] = [casePolice, caseInvest, caseSafe]
