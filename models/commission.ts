import mongoose, { Schema, models } from "mongoose";

/* Hoa hồng môi giới: mỗi lần admin chuyển tiền hoa hồng cho người giới thiệu khách thuê 1 phòng. */
/* Có thể lưu khi mới có ảnh chuyển khoản, điền các trường sau. */
const commissionSchema = new Schema(
  {
    room: { type: String, default: "", trim: true }, // "102 NTL"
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

const Commission = models.Commission || mongoose.model("Commission", commissionSchema);
export default Commission;
