import { useParams } from 'react-router-dom'
import { ComingSoon } from '../components/ui/ComingSoon'

export default function CaseDetailPage() {
  const { id } = useParams()
  return <ComingSoon note={`Mã hồ sơ: ${id}`} />
}
