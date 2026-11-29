import { createElement } from 'react'
import {
  DauTuSinhLoiIcon,
  GiaDanhCongAnIcon,
  HoanTienDonHangAoIcon,
  MuonTienNguoiQuenIcon,
  TinhCamQuaMangIcon,
  TrungThuongIcon,
  ViecNheLuongCaoIcon,
  BiLuaIcon,
} from '../../assets/icons'
import type { TileIcon } from '../ui/ServiceTile'

/** Icon tự vẽ cho 7 kịch bản lừa đảo, khóa là id kịch bản của backend */
const SCENARIO_ICONS: Record<string, TileIcon> = {
  'gia-danh-cong-an': GiaDanhCongAnIcon,
  'dau-tu-sinh-loi': DauTuSinhLoiIcon,
  'hoan-tien-don-hang-ao': HoanTienDonHangAoIcon,
  'muon-tien-nguoi-quen': MuonTienNguoiQuenIcon,
  'tinh-cam-qua-mang': TinhCamQuaMangIcon,
  'trung-thuong': TrungThuongIcon,
  'viec-nhe-luong-cao': ViecNheLuongCaoIcon,
}

/** Icon của một kịch bản. Kịch bản lạ dùng icon cảnh báo chung */
export function ScenarioIcon({ id, className }: { id: string; className?: string }) {
  return createElement(SCENARIO_ICONS[id] ?? BiLuaIcon, { className })
}
