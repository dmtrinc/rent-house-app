import { cleanTransfer } from "./transfer";

/** Nội dung chuyển khoản tạm ứng, ví dụ "Angiahouse tam ung luong thang 12". */
export function advanceNote(content: string): string {
  return `Angiahouse tam ung ${content.trim().replace(/\s+/g, " ")}`;
}

/** Lọc dữ liệu tạm ứng gửi lên — chỉ nhận các trường hợp lệ. */
export function cleanAdvance(body: any): Record<string, unknown> {
  return cleanTransfer(body, "content", advanceNote);
}
