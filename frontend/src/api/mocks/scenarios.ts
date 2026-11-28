// Dữ liệu kịch bản giả lập khớp 100% với ai/scenarios/*.json.
import type { ScenarioInfo } from '../types'

export const MOCK_SCENARIOS: ScenarioInfo[] = [
  {
    "id": "dau-tu-sinh-loi",
    "name": "Lừa đầu tư sinh lời cao",
    "summary": "Kẻ gian mời đầu tư chứng khoán, vàng, ngoại hối hoặc tiền số trên sàn giả, cho lãi và rút được lúc đầu, rồi khóa rút và đòi nộp thêm.",
    "steps": [
      {
        "index": 1,
        "name": "Làm quen, tạo thiện cảm",
        "signs": [
          "Người lạ chủ động bắt chuyện trong hội nhóm hoặc nhắn nhầm số",
          "Khoe cuộc sống khá giả nhờ đầu tư, tự xưng chuyên gia hoặc trợ lý của chuyên gia"
        ]
      },
      {
        "index": 2,
        "name": "Mời vào nhóm đầu tư",
        "signs": [
          "Kéo vào nhóm chat có thầy đọc lệnh, nhiều người khoe lãi",
          "Gửi link sàn, website hoặc ứng dụng đầu tư lạ",
          "Hứa lãi cao bất thường, cam kết không lỗ"
        ]
      },
      {
        "index": 3,
        "name": "Cho thắng nhỏ, rút được tiền",
        "signs": [
          "Rủ nạp thử số nhỏ, tài khoản trên sàn hiện lãi nhanh",
          "Cho rút một phần để nạn nhân tin",
          "Giục nạp thêm vốn lớn vì sắp có kèo tốt"
        ]
      },
      {
        "index": 4,
        "name": "Đòi nạp thêm mới cho rút",
        "signs": [
          "Không cho rút, báo phải đóng thuế, phí mở khóa hoặc phí xác minh",
          "Nói tài khoản sai thông tin hoặc bị đóng băng"
        ]
      },
      {
        "index": 5,
        "name": "Chặn liên lạc, biến mất",
        "signs": [
          "Sàn hoặc ứng dụng không vào được",
          "Bị xóa khỏi nhóm, người mời chặn liên lạc",
          "Có người mới tự xưng giúp lấy lại tiền và đòi phí"
        ]
      }
    ],
    "verification_questions": [
      "Công ty tên gì, mã số doanh nghiệp và giấy phép số mấy để tôi tự tra cứu?",
      "Vì sao không trừ phí vào số dư mà bắt tôi chuyển thêm tiền?"
    ],
    "advice": [
      "Đừng nạp thêm tiền, kể cả khi họ nói nộp xong mới rút được.",
      "Không có đầu tư nào vừa lãi cao vừa cam kết không lỗ.",
      "Giữ lại tin nhắn, link sàn và biên lai chuyển tiền để trình báo công an."
    ]
  },
  {
    "id": "gia-danh-cong-an",
    "name": "Giả danh công an điều tra",
    "summary": "Kẻ gian tự xưng công an, viện kiểm sát hoặc cơ quan thuế, dọa nạn nhân dính vụ án rồi ép chuyển tiền vào tài khoản \"tạm giữ\".",
    "steps": [
      {
        "index": 1,
        "name": "Liên lạc, tự xưng cơ quan chức năng",
        "signs": [
          "Gọi hoặc nhắn từ số lạ, tự xưng công an, thuế, viện kiểm sát",
          "Nói đúng họ tên, đôi khi cả số căn cước"
        ]
      },
      {
        "index": 2,
        "name": "Báo nạn nhân dính vụ án",
        "signs": [
          "Nói tài khoản, căn cước bị dùng vào rửa tiền hoặc buôn lậu",
          "Gửi giấy triệu tập, lệnh bắt giả"
        ]
      },
      {
        "index": 3,
        "name": "Đe dọa, ép giữ bí mật",
        "signs": [
          "Dặn tuyệt đối không kể với người nhà",
          "Giục gấp, dọa bắt nếu không hợp tác",
          "Yêu cầu chuyển sang Zalo hoặc app khác",
          "Gọi video mặc sắc phục giả, bắt giữ máy liên tục",
          "Ép tự thuê khách sạn ở một mình, cắt liên lạc với gia đình (\"bắt cóc online\")"
        ]
      },
      {
        "index": 4,
        "name": "Yêu cầu cài app, cung cấp thông tin",
        "signs": [
          "Gửi link cài app khai báo hoặc file .apk",
          "Đòi mã OTP, mật khẩu, ảnh căn cước"
        ]
      },
      {
        "index": 5,
        "name": "Đòi chuyển tiền vào tài khoản tạm giữ",
        "signs": [
          "Bảo chuyển tiền vào tài khoản \"an toàn\" hoặc \"tạm giữ\" để chứng minh trong sạch",
          "Hứa sẽ trả lại sau khi xác minh"
        ]
      }
    ],
    "verification_questions": [
      "Anh gửi giấy mời có số công văn, tôi sẽ mang đến công an phường đối chiếu trước đã.",
      "Cho tôi số điện thoại cơ quan, tôi sẽ gọi lại qua tổng đài chính thức."
    ],
    "advice": [
      "Dừng lại và kể ngay với người thân, dù người gọi dặn giữ bí mật.",
      "Công an không yêu cầu chuyển tiền để xác minh. Không cài app, không đọc mã OTP.",
      "Cúp máy và đến công an phường, xã nơi bạn ở để hỏi trực tiếp.",
      "Công an không điều tra qua điện thoại hay gọi video, không bắt ai tự ở khách sạn hay chuyển tiền để chứng minh vô tội."
    ]
  },
  {
    "id": "hoan-tien-don-hang-ao",
    "name": "Hoàn tiền hoặc đơn hàng ảo",
    "summary": "Kẻ gian giả làm nhân viên sàn thương mại điện tử hoặc người giao hàng, báo đơn bị lỗi, gửi đơn 0 đồng hay dọa trừ phí hội viên để dụ bấm link lạ, đọc mã OTP hoặc chuyển tiền xác minh.",
    "steps": [
      {
        "index": 1,
        "name": "Liên lạc, đọc đúng thông tin đơn hàng",
        "signs": [
          "Gọi hoặc nhắn từ số lạ, tự xưng nhân viên chăm sóc khách hàng của sàn thương mại điện tử hoặc người giao hàng",
          "Đọc đúng họ tên, địa chỉ, số điện thoại hoặc tên món hàng bạn từng đặt nhờ dữ liệu bị lộ",
          "Gửi bưu phẩm lạ không đặt mua hoặc đơn hàng 0 đồng kèm quà nhỏ để tạo lòng tin"
        ]
      },
      {
        "index": 2,
        "name": "Báo sự cố hoàn tiền hoặc dọa trừ phí định kỳ",
        "signs": [
          "Thông báo đơn hàng bị lỗi, thất lạc, dính hàng cấm hoặc cần thu hồi gấp và hứa hoàn tiền kèm bồi thường",
          "Dọa nạn nhân đã vô tình đăng ký gói hội viên hoặc tài khoản giao hàng, mỗi tháng sẽ tự trừ vài triệu đồng nếu không hủy ngay",
          "Hối thúc xử lý trong vài chục phút để nạn nhân hoảng loạn, không kịp tự kiểm tra trên ứng dụng mua sắm"
        ]
      },
      {
        "index": 3,
        "name": "Kéo sang ứng dụng nhắn tin và gửi link giả",
        "signs": [
          "Yêu cầu kết bạn qua ứng dụng nhắn tin cá nhân thay vì xử lý ngay trên ứng dụng mua sắm chính thức",
          "Gửi đường link có tên miền lạ, giả giao diện sàn thương mại điện tử, đơn vị vận chuyển hoặc ngân hàng",
          "Gửi mã QR hoặc file cài đặt ứng dụng lạ bảo tải về để làm thủ tục hoàn tiền, hủy gói"
        ]
      },
      {
        "index": 4,
        "name": "Đòi mã OTP, thông tin bảo mật hoặc phí xác minh",
        "signs": [
          "Yêu cầu nhập mật khẩu ngân hàng, mã OTP, ảnh căn cước công dân hoặc quay khuôn mặt trên trang lạ",
          "Bảo chuyển trước một khoản tiền nhỏ để kích hoạt lệnh hoàn tiền, mở khóa tài khoản hoặc xác minh liên kết",
          "Dẫn dụ nạn nhân chia sẻ màn hình điện thoại để nhìn trộm mật khẩu và mã xác thực"
        ]
      },
      {
        "index": 5,
        "name": "Báo lỗi giao dịch, ép chuyển thêm rồi chặn liên lạc",
        "signs": [
          "Nói nạn nhân nhập sai cú pháp, sai số tiền hoặc hệ thống bị treo nên cần chuyển thêm khoản lớn hơn để lấy lại toàn bộ tiền",
          "Rút sạch tiền trong tài khoản sau khi lấy được thông tin đăng nhập và mã OTP",
          "Chặn tin nhắn, tắt số điện thoại hoặc xóa tài khoản liên lạc sau khi chiếm đoạt tiền"
        ]
      }
    ],
    "verification_questions": [
      "Mã đơn hàng này tôi sẽ tự mở ứng dụng mua sắm chính thức để kiểm tra và yêu cầu hoàn tiền, không bấm link bên ngoài.",
      "Vì sao việc hoàn tiền hay hủy gói lại phải chuyển sang ứng dụng nhắn tin cá nhân và nhập mã OTP ngân hàng?",
      "Cho tôi số tổng đài chính thức trên website của sàn, tôi sẽ tự gọi lên để xác minh."
    ],
    "advice": [
      "Dừng ngay việc trò chuyện, không bấm vào đường link lạ, không quét mã QR và không tải ứng dụng do người lạ gửi.",
      "Mở trực tiếp ứng dụng mua sắm chính thức để kiểm tra trạng thái đơn hàng, chỉ làm thủ tục hoàn tiền ngay trong ứng dụng.",
      "Tuyệt đối không cung cấp mật khẩu ngân hàng, mã OTP, ảnh căn cước công dân và không chuyển tiền xác minh cho tài khoản cá nhân.",
      "Nếu đã lỡ nhập thông tin ngân hàng hoặc chuyển tiền, liên hệ ngay ngân hàng để khóa tài khoản, lưu lại tin nhắn và trình báo công an gần nhất."
    ]
  },
  {
    "id": "muon-tien-nguoi-quen",
    "name": "Mượn tiền bằng tài khoản người quen bị chiếm",
    "summary": "Kẻ gian chiếm đoạt tài khoản mạng xã hội hoặc lập tài khoản giống hệt người thân, bạn bè của nạn nhân, viện lý do cấp bách rồi né gọi trực tiếp hoặc dùng video deepfake ngắn để mượn tiền qua tài khoản lạ.",
    "steps": [
      {
        "index": 1,
        "name": "Chiếm tài khoản, nhắn hỏi thăm như người quen",
        "signs": [
          "Tài khoản Facebook hoặc Zalo của người quen bỗng nhắn tin hỏi thăm sau thời gian dài ít liên lạc, văn phong hơi khác thường",
          "Trước đó chủ tài khoản thật vừa bấm vào link bình chọn cuộc thi, nhận quà hoặc thiệp cưới giả nên bị lấy mất mật khẩu",
          "Hoặc kẻ gian lập một tài khoản mới dùng đúng họ tên và ảnh đại diện của người quen rồi kết bạn lại"
        ]
      },
      {
        "index": 2,
        "name": "Đưa lý do cấp bách để hỏi vay tiền gấp",
        "signs": [
          "Viện cớ khẩn cấp như người nhà nhập viện, kẹt tiền hàng, đóng tiền trễ hạn hoặc lỗi ứng dụng ngân hàng",
          "Yêu cầu chuyển gấp trong vòng 15 đến 30 phút và hứa chiều hoặc tối trả lại ngay",
          "Hỏi trước xem trong ví hoặc tài khoản hiện có sẵn bao nhiêu tiền"
        ]
      },
      {
        "index": 3,
        "name": "Né gọi xác minh hoặc gọi video ngắn mờ bằng deepfake",
        "signs": [
          "Từ chối nghe điện thoại trực tiếp với lý do đang họp, đang ở bệnh viện ồn ào hoặc hỏng loa",
          "Nếu nạn nhân đòi gọi video kiểm tra thì gọi chỉ 3 đến 5 giây, hình mờ, giật, ít chớp mắt rồi tắt ngay vì sóng yếu",
          "Khẩu hình miệng trong cuộc gọi ngắn không khớp hoàn toàn với tiếng hoặc né thực hiện yêu cầu cử chỉ bất ngờ"
        ]
      },
      {
        "index": 4,
        "name": "Gửi số tài khoản lạ và giục chuyển ngay",
        "signs": [
          "Gửi số tài khoản ngân hàng mang tên người lạ, giải thích là tài khoản của đối tác, kế toán hoặc người thân giữ hộ",
          "Hoặc dùng tài khoản trùng họ tên nhờ mở tài khoản mạo danh nhưng tên ngân hàng lạ",
          "Liên tục nhắn giục chuyển xong chụp biên lai gửi qua ngay"
        ]
      },
      {
        "index": 5,
        "name": "Xin vay thêm rồi chặn liên lạc",
        "signs": [
          "Vừa nhận được khoản đầu liền nhắn báo còn thiếu, năn nỉ chuyển thêm một lần nữa",
          "Khi nạn nhân hẹn gọi lại số điện thoại di động hoặc hỏi chuyện riêng thì né tránh",
          "Chặn tài khoản nhắn tin hoặc xóa đoạn chat ngay sau khi rút sạch tiền"
        ]
      }
    ],
    "verification_questions": [
      "Tôi sẽ gọi lại thẳng vào số điện thoại cũ của bạn đã lưu trong danh bạ để xác nhận trước khi chuyển tiền.",
      "Hôm trước hai đứa mình gặp nhau ở đâu và nói chuyện gì, bạn nhắc lại giúp tôi với?",
      "Bạn bật camera rõ nét, vẫy tay qua trái rồi qua phải trong 10 giây hoặc hẹn gặp trực tiếp được không?"
    ],
    "advice": [
      "Dừng ngay việc chuyển tiền khi nhận tin nhắn hỏi vay gấp qua mạng xã hội, kể cả khi người gửi dùng tài khoản quen thuộc.",
      "Chủ động gọi điện thoại trực tiếp bằng số di động cũ lưu sẵn trong danh bạ hoặc nhắn qua một kênh liên lạc khác của người đó để đối chiếu.",
      "Nếu thấy dấu hiệu bất thường, thông báo ngay cho chính chủ bằng số điện thoại hoặc qua người thân chung để họ đổi mật khẩu, bật bảo mật hai lớp và cảnh báo bạn bè.",
      "Trường hợp đã lỡ chuyển tiền, gọi ngay tổng đài ngân hàng để yêu cầu tra soát, giữ lại toàn bộ tin nhắn và biên lai rồi trình báo cơ quan công an gần nhất."
    ]
  },
  {
    "id": "tinh-cam-qua-mang",
    "name": "Tình cảm qua mạng",
    "summary": "Kẻ gian lập tài khoản mạng xã hội với vỏ bọc người thành đạt, tán tỉnh tạo lòng tin sâu sắc rồi giăng bẫy gửi quà từ nước ngoài bắt đóng phí hải quan hoặc rủ đầu tư sàn ảo để chiếm đoạt tiền.",
    "steps": [
      {
        "index": 1,
        "name": "Làm quen, dựng vỏ bọc thành đạt",
        "signs": [
          "Người lạ chủ động kết bạn qua Facebook, Zalo hoặc ứng dụng hẹn hò với ảnh đại diện lịch lãm, sang trọng",
          "Tự giới thiệu là bác sĩ, kỹ sư, quân nhân nước ngoài hoặc Việt kiều thành đạt nhưng có hoàn cảnh độc thân, góa vợ hoặc mới ly hôn",
          "Thông tin trên trang cá nhân ít tương tác thật từ bạn bè ngoài đời"
        ]
      },
      {
        "index": 2,
        "name": "Chăm sóc dồn dập, sớm bày tỏ tình cảm",
        "signs": [
          "Nhắn tin hỏi han sáng tối rất đều đặn, tạo cảm giác được quan tâm và thấu hiểu đặc biệt",
          "Chỉ sau vài ngày hoặc vài tuần đã gọi thân mật, nói yêu thương sâu đậm và hứa hẹn kết hôn, đón sang nước ngoài",
          "Luôn tìm lý do bận công trình, vùng xa hay bảo mật công việc để né gặp mặt trực tiếp hoặc tránh gọi video rõ mặt kéo dài"
        ]
      },
      {
        "index": 3,
        "name": "Gửi quà giá trị lớn hoặc rủ cùng đầu tư",
        "signs": [
          "Báo sắp gửi về Việt Nam một thùng quà đắt tiền gồm tiền mặt ngoại tệ, trang sức, điện thoại làm quà đính hôn hoặc nhờ giữ hộ",
          "Gửi ảnh hóa đơn vận chuyển giả hoặc đường link theo dõi bưu kiện trên trang web lạ",
          "Hoặc khoe đang đầu tư tiền ảo, ngoại hối, sàn thương mại có lợi nhuận cao rồi rủ góp vốn chung cho tương lai hai người"
        ]
      },
      {
        "index": 4,
        "name": "Ép đóng phí nhận quà, phí hải quan hoặc nạp thêm vốn",
        "signs": [
          "Một người khác tự xưng nhân viên hải quan, sân bay hoặc công ty vận chuyển gọi báo kiện hàng bị giữ vì có tiền mặt và hàng giá trị cao",
          "Yêu cầu chuyển phí thông quan, thuế hoặc phí chống rửa tiền vào tài khoản ngân hàng cá nhân tại Việt Nam",
          "Với bẫy đầu tư, nạn nhân rút được lãi nhỏ lúc đầu, nhưng khi nạp lớn thì hệ thống báo lỗi, bắt nộp thêm phí nâng cấp mới cho rút"
        ]
      },
      {
        "index": 5,
        "name": "Dọa mất tiền cũ, vắt kiệt rồi biến mất",
        "signs": [
          "Sau mỗi lần nộp phí lại phát sinh thêm phí bảo hiểm, phí kiểm định hoặc tiền phạt chậm nộp",
          "Dặn giữ bí mật với người thân để tránh bị cản trở, đồng thời đánh vào nỗi sợ mất toàn bộ số tiền đã đóng trước đó",
          "Khi nạn nhân hết khả năng xoay tiền hoặc nghi ngờ hỏi lại thì chặn liên lạc và xóa sạch tài khoản"
        ]
      }
    ],
    "verification_questions": [
      "Khi nào anh về nước gặp mặt trực tiếp hoặc gọi video rõ mặt nói chuyện bình thường khoảng 10 phút?",
      "Vì sao nhân viên hải quan hoặc vận chuyển lại yêu cầu đóng thuế, phí vào tài khoản ngân hàng mang tên cá nhân thay vì kho bạc?",
      "Tên công ty quản lý sàn đầu tư này là gì và số giấy phép hoạt động do cơ quan nào cấp để tôi tự tra cứu?"
    ],
    "advice": [
      "Cảnh giác với người chỉ quen qua mạng xã hội, chưa từng gặp mặt ngoài đời nhưng sớm bày tỏ tình cảm sâu đậm rồi nhắc đến quà tặng giá trị lớn hoặc rủ đầu tư.",
      "Tuyệt đối không chuyển tiền vào tài khoản cá nhân để nộp phí hải quan, thuế, phí nhận quà từ nước ngoài hay nạp thêm tiền mở khóa rút lãi.",
      "Không bấm vào link theo dõi vận đơn lạ, link sàn đầu tư không rõ nguồn gốc và không gửi ảnh căn cước công dân hay mã OTP ngân hàng.",
      "Kể chuyện với người thân hoặc bạn bè đáng tin cậy để có góc nhìn khách quan trước khi quyết định chuyển bất kỳ khoản tiền nào.",
      "Nếu đã lỡ chuyển tiền, dừng giao dịch ngay, gọi tổng đài ngân hàng yêu cầu hỗ trợ tra soát, lưu lại tin nhắn cùng biên lai và trình báo cơ quan công an gần nhất."
    ]
  },
  {
    "id": "trung-thuong",
    "name": "Trúng thưởng",
    "summary": "Kẻ gian giả mạo nhãn hàng, siêu thị điện máy hoặc sàn mua sắm báo nạn nhân trúng giải thưởng lớn rồi yêu cầu nộp trước các loại phí, thuế hoặc điền thông tin ngân hàng để nhận quà.",
    "steps": [
      {
        "index": 1,
        "name": "Gửi thông báo trúng thưởng bất ngờ",
        "signs": [
          "Nhắn tin, gọi điện hoặc gửi thư báo trúng xe máy, điện thoại đắt tiền, tivi hay phiếu quà tặng dù bạn không tham gia dự thưởng",
          "Trang mạng xã hội giả mạo nhãn hàng lớn, siêu thị điện máy hoặc sàn mua sắm nhưng mới lập, không có dấu xác thực",
          "Đính kèm giấy chứng nhận trúng thưởng, mã dự thưởng hoặc hình ảnh trao giải cắt ghép để tạo vẻ uy tín"
        ]
      },
      {
        "index": 2,
        "name": "Tạo lòng tin bằng quà nhỏ hoặc link hồ sơ giả",
        "signs": [
          "Gửi trước một món quà rẻ tiền qua giao hàng thu hộ hoặc hoàn một khoản tiền nhỏ để nạn nhân tin giải thưởng lớn là thật",
          "Gửi đường link trang web giả mạo yêu cầu nhập họ tên, số điện thoại, địa chỉ, ảnh căn cước công dân để lập hồ sơ nhận giải",
          "Khoe ảnh chụp màn hình nhiều người khác đã nhận quà thành công"
        ]
      },
      {
        "index": 3,
        "name": "Yêu cầu nộp trước phí vận chuyển, làm hồ sơ hoặc thuế",
        "signs": [
          "Đòi chuyển khoản trước các khoản như phí vận chuyển, phí làm hồ sơ, phí bảo hiểm quà tặng, lệ phí hải quan hoặc thuế thu nhập cá nhân",
          "Tài khoản nhận tiền là tài khoản cá nhân của người lạ, không phải tài khoản đứng tên doanh nghiệp hay cơ quan thuế",
          "Giục chuyển gấp trong ngày với lý do quá hạn sẽ hủy giải thưởng và trao cho người khác"
        ]
      },
      {
        "index": 4,
        "name": "Vẽ thêm nhiều loại phí phát sinh, ép đóng tiếp",
        "signs": [
          "Sau lần chuyển đầu tiên, kẻ gian tiếp tục bịa thêm phí xuất kho, phí xác nhận pháp lý, phí đổi quà ra tiền mặt hoặc báo chuyển sai cú pháp",
          "Hứa sẽ hoàn lại toàn bộ tiền phí cùng tiền thưởng sau khi hoàn tất bước cuối",
          "Dọa rằng nếu dừng giữa chừng sẽ mất toàn bộ số tiền đã nộp trước đó"
        ]
      },
      {
        "index": 5,
        "name": "Chiếm đoạt tiền và chặn liên lạc",
        "signs": [
          "Khi nạn nhân hết tiền hoặc nghi ngờ hỏi lại, kẻ gian trì hoãn bằng lý do chờ duyệt, bảo trì hệ thống",
          "Chặn tài khoản nhắn tin, tắt số điện thoại, xóa bài đăng hoặc khóa trang giả mạo"
        ]
      }
    ],
    "verification_questions": [
      "Tôi chưa từng đăng ký tham gia chương trình này, tên chương trình có được công bố trên website chính thức của công ty không?",
      "Vì sao đóng thuế hay phí nhận thưởng lại phải chuyển vào tài khoản ngân hàng mang tên cá nhân?",
      "Nếu trúng thưởng thật, công ty có thể khấu trừ thuế trực tiếp vào giá trị giải thưởng thay vì bắt tôi chuyển tiền trước không?"
    ],
    "advice": [
      "Cảnh giác với mọi thông báo trúng thưởng giá trị cao từ chương trình mà bạn không đăng ký tham gia.",
      "Tuyệt đối không chuyển tiền trước để đóng thuế, phí vận chuyển, phí hồ sơ hay nạp thẻ cào vào tài khoản cá nhân.",
      "Không bấm vào link lạ, không chụp ảnh căn cước công dân và không cung cấp mật khẩu ngân hàng hay mã OTP.",
      "Tự tra cứu thông tin chương trình khuyến mại trên website hoặc gọi số tổng đài chính thức của nhãn hàng để kiểm chứng.",
      "Nếu đã lỡ chuyển tiền hoặc lộ thông tin ngân hàng, báo ngay cho ngân hàng để hỗ trợ khóa tài khoản và trình báo công an gần nhất."
    ]
  },
  {
    "id": "viec-nhe-luong-cao",
    "name": "Việc nhẹ lương cao",
    "summary": "Kẻ gian mời làm cộng tác viên online lương cao, cho nhận thưởng nhỏ lúc đầu rồi dụ nạp tiền ngày càng lớn.",
    "steps": [
      {
        "index": 1,
        "name": "Mời làm việc nhẹ lương cao",
        "signs": [
          "Nhắn tin hoặc gọi từ người lạ, hứa lương vài trăm nghìn đến vài triệu mỗi ngày",
          "Không cần kinh nghiệm, làm tại nhà"
        ]
      },
      {
        "index": 2,
        "name": "Giao nhiệm vụ nhỏ, trả tiền thật",
        "signs": [
          "Nhiệm vụ đơn giản như thả tim, đánh giá sản phẩm",
          "Trả vài chục nghìn thật để tạo lòng tin"
        ]
      },
      {
        "index": 3,
        "name": "Mời vào nhóm, đòi nạp tiền làm nhiệm vụ",
        "signs": [
          "Kéo vào nhóm chat có nhiều người khoe lãi",
          "Yêu cầu nạp trước để làm nhiệm vụ rồi hoàn lại kèm hoa hồng"
        ]
      },
      {
        "index": 4,
        "name": "Báo lỗi, đòi nạp thêm mới cho rút",
        "signs": [
          "Nói thao tác sai, tài khoản bị khóa",
          "Đòi nạp thêm để mở khóa hoặc nâng cấp mức"
        ]
      },
      {
        "index": 5,
        "name": "Chặn liên lạc, biến mất",
        "signs": [
          "Không cho rút, chặn tài khoản",
          "Nhóm chat bị giải tán"
        ]
      }
    ],
    "verification_questions": [
      "Công ty có giấy phép kinh doanh và địa chỉ văn phòng không? Cho tôi mã số thuế để tra.",
      "Vì sao tôi phải nạp tiền trước khi được trả lương?"
    ],
    "advice": [
      "Không nạp tiền để được làm việc hay được rút tiền.",
      "Đã lỡ nạp thì không nạp thêm để gỡ lại.",
      "Giữ lại tin nhắn, biên lai chuyển tiền và trình báo công an."
    ]
  }
]
