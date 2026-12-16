"use client";
import { advanceNote } from "../../lib/advance";
import TransferTab, { type TransferConfig } from "./TransferTab";

const CFG: TransferConfig = {
  endpoint: "/api/admin/advances",
  subject: "content",
  subjectLabel: "Nội dung tạm ứng",
  subjectHeader: "Khoản tạm ứng",
  subjectPlaceholder: "vd. luong thang 12",
  note: advanceNote,
  title: "💵 Chuyển tiền tạm ứng",
  noun: "khoản tạm ứng",
  nameSources: ["/api/admin/commissions", "/api/admin/expenses"],
};

export default function AdvanceTab() {
  return <TransferTab cfg={CFG} />;
}
