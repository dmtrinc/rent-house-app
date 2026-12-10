import { NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import connectDB from "@/lib/mongodb";
import Expense from "@/models/expense";
import { cleanExpense } from "@/lib/expense";
import { guard } from "../../billing/_shared";

type Ctx = { params: Promise<{ id: string }> };

/** Sửa 1 lần chuyển (vd. cập nhật / đổi / xóa ảnh chụp chuyển khoản). */
export async function PATCH(req: Request, { params }: Ctx) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return NextResponse.json({ error: "Sai mã" }, { status: 400 });
  try {
    const data = cleanExpense(await req.json());
    if (data.content === "" || data.bankAccount === "" || data.bankBin === "")
      return NextResponse.json({ error: "Thiếu nội dung chi / ngân hàng / số tài khoản" }, { status: 400 });
    await connectDB();
    const doc = await Expense.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
    if (!doc) return NextResponse.json({ error: "Không tìm thấy" }, { status: 404 });
    return NextResponse.json(doc);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return NextResponse.json({ error: "Sai mã" }, { status: 400 });
  await connectDB();
  await Expense.findByIdAndDelete(id);
  return NextResponse.json({ ok: true });
}
