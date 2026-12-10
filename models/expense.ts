import mongoose, { Schema, models } from "mongoose";

/* Chi phí: mỗi lần admin chuyển tiền trả 1 khoản chi (sửa chữa, mua đồ, dịch vụ…). */
/* Có thể lưu khi mới có ảnh chuyển khoản, điền các trường sau. */
const expenseSchema = new Schema(
  {
    content: { type: String, default: "", trim: true }, // "sửa điện 102 NTL"
    bankBin: { type: String, default: "" },
    bankAccount: { type: String, default: "", trim: true },
    accountName: { type: String, default: "", trim: true },
    amount: { type: Number, default: 0 },
    note: { type: String, default: "", trim: true }, // nội dung chuyển khoản
    paidAt: { type: Date, default: () => new Date() },
    proofUrl: { type: String, default: "" }, // ảnh chụp đã chuyển khoản (Cloudinary)
    proofRotation: { type: Number, default: 0 }, // góc xoay ảnh khi xem: 0 / 90 / 180 / 270
  },
  { timestamps: true }
);

const Expense = models.Expense || mongoose.model("Expense", expenseSchema);
export default Expense;
