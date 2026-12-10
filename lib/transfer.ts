import { parseNumber } from "./billing";

/** Góc xoay về 0 / 90 / 180 / 270. */
export function normRotation(deg: number): number {
  return (((Math.round(deg / 90) * 90) % 360) + 360) % 360;
}

/** Chỉ nhận ảnh đã upload lên Cloudinary của site. */
export function isProofUrl(v: unknown): v is string {
  return typeof v === "string" && /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(v);
}

/**
 * Lọc dữ liệu 1 lần chuyển khoản (hoa hồng, chi phí…) gửi lên — chỉ nhận các trường hợp lệ.
 * `subject` là tên trường mô tả khoản chuyển (vd. "room"), `note` tạo nội dung CK từ trường đó.
 */
export function cleanTransfer(body: any, subject: string, note: (s: string) => string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (body[subject] !== undefined) out[subject] = String(body[subject]).trim().replace(/\s+/g, " ");
  if (body.bankBin !== undefined) out.bankBin = String(body.bankBin).replace(/\D/g, "");
  if (body.bankAccount !== undefined) out.bankAccount = String(body.bankAccount).replace(/\s/g, "");
  if (body.accountName !== undefined) out.accountName = String(body.accountName ?? "").trim().toUpperCase();
  if (body.amount !== undefined) out.amount = Math.max(0, parseNumber(body.amount));
  if (body.paidAt !== undefined) {
    const d = new Date(String(body.paidAt));
    if (!isNaN(d.getTime())) out.paidAt = d;
  }
  if (body.proofUrl !== undefined) {
    if (body.proofUrl === "" || body.proofUrl === null) out.proofUrl = "";
    else if (isProofUrl(body.proofUrl)) out.proofUrl = body.proofUrl;
  }
  if (body.proofRotation !== undefined) out.proofRotation = normRotation(parseNumber(body.proofRotation));
  else if (out.proofUrl !== undefined) out.proofRotation = 0; // đổi / xóa ảnh → về góc 0
  if (out[subject] !== undefined) out.note = out[subject] ? note(out[subject] as string) : "";
  return out;
}
