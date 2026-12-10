import { cleanTransfer } from "./transfer";

/** Nội dung chuyển khoản chi phí, ví dụ "Angiahouse cp sua dien 102 NTL". */
export function expenseNote(content: string): string {
  return `Angiahouse cp ${content.trim().replace(/\s+/g, " ")}`;
}

/** Lọc dữ liệu chi phí gửi lên — chỉ nhận các trường hợp lệ. */
export function cleanExpense(body: any): Record<string, unknown> {
  return cleanTransfer(body, "content", expenseNote);
}
