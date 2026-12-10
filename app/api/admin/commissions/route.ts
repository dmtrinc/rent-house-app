import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Commission from "@/models/commission";
import { cleanCommission } from "@/lib/commission";
import { guard } from "../billing/_shared";

export const dynamic = "force-dynamic";

/** Danh sách hoa hồng môi giới đã chuyển, mới nhất trước. */
export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  await connectDB();
  return NextResponse.json(await Commission.find().sort({ paidAt: -1, createdAt: -1 }).lean());
}

/** Ghi nhận 1 lần chuyển hoa hồng. */
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  try {
    const data = cleanCommission(await req.json());
    // Có ảnh chuyển khoản → cho lưu trước, điền thông tin sau
    if (!data.proofUrl) {
      if (!data.room) return NextResponse.json({ error: "Thiếu số phòng" }, { status: 400 });
      if (!data.bankBin) return NextResponse.json({ error: "Chưa chọn ngân hàng" }, { status: 400 });
      if (!data.bankAccount) return NextResponse.json({ error: "Thiếu số tài khoản" }, { status: 400 });
    }
    await connectDB();
    return NextResponse.json(await Commission.create(data));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
