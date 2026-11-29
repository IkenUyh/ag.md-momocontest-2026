import { Link } from 'react-router-dom'
import { DISCLAIMER } from '../../config'

export function Footer() {
  return (
    <footer className="space-y-1 px-4 pt-8 pb-6 text-center text-xs text-ink-muted">
      <p>{DISCLAIMER}</p>
      <p>
        <Link
          to="/about"
          className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-ink"
        >
          Thông tin bản dựng
        </Link>
      </p>
    </footer>
  )
}
