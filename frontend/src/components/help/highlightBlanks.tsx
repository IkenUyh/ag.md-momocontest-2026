/** Tách chữ thành các đoạn thường và các chỗ cần tự điền dạng [Họ và tên]. */
export function highlightBlanks(text: string) {
  return text.split(/(\[[^\]]+\])/g).map((part, i) =>
    /^\[[^\]]+\]$/.test(part) ? (
      <mark key={i} className="rounded-sm bg-check-soft px-0.5 text-check">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}
