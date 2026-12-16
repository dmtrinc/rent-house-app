import mongoose, { Schema, models } from "mongoose";

/* Tạm ứng: mỗi lần admin chuyển tiền tạm ứng (lương, mua vật tư…). */
/* Có thể lưu khi mới có ảnh chuyển khoản, điền các trường sau. */
const advanceSchema = new Schema(
  {
    content: { type: String, default: "", trim: true }, // "lương tháng 12"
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

const Advance = models.Advance || mongoose.model("Advance", advanceSchema);
export default Advance;
