# Quy ước làm việc

- Nhánh `main` luôn chạy được. Mỗi việc làm trên nhánh riêng: `fe/...`, `be/...`, `ai/...`, `ops/...`.
- Commit theo dạng `feat(fe): ...`, `fix(be): ...`, `docs: ...`, `chore: ...`.
- Mở pull request vào `main`, ít nhất một người khác xem qua trước khi merge. Trước 01/12 được tự merge nếu gấp, nhưng phải báo trong nhóm chat.
- Không commit file `.env` hay API key. Secret chỉ đặt trong biến môi trường.
- Khóa code lúc 23:59 ngày 01/12. Ngoại lệ duy nhất là #88 (02/12, thêm biến `LLM_REASONING_EFFORT`, 3 dòng có test) vì dịch vụ trung gian trammay ngừng hẳn và phải chuyển sang Gemini API chính thức. Từ bản `e523ddc` (tag `v1.0-submit`) không merge thêm code, chỉ sửa tài liệu.
- Sau hạn nộp 23:59 ngày 03/12 không sửa code và không deploy lại.
