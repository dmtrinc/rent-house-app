import { cleanTransfer } from "./transfer";

export { normRotation, isProofUrl } from "./transfer";

/** Nội dung chuyển khoản hoa hồng môi giới, ví dụ "Angiahouse hh mg 102 NTL". */
export function commissionNote(room: string): string {
  return `Angiahouse hh mg ${room.trim().replace(/\s+/g, " ")}`;
}

/** Lọc dữ liệu hoa hồng gửi lên — chỉ nhận các trường hợp lệ. */
export function cleanCommission(body: any): Record<string, unknown> {
  return cleanTransfer(body, "room", commissionNote);
}
