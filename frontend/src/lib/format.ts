const vnd = new Intl.NumberFormat('vi-VN')

/** 2450000 thành "2.450.000 đ" */
export function formatVnd(amount: number): string {
  return `${vnd.format(amount)} đ`
}
