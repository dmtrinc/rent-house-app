"use client";
import { expenseNote } from "../../lib/expense";
import TransferTab, { type TransferConfig } from "./TransferTab";

const CFG: TransferConfig = {
  endpoint: "/api/admin/expenses",
  subject: "content",
  subjectLabel: "Nội dung chi",
  subjectHeader: "Khoản chi",
  subjectPlaceholder: "vd. sua dien 102 NTL",
  note: expenseNote,
  title: "🧾 Chuyển tiền chi phí",
  noun: "khoản chi",
  nameSources: ["/api/admin/commissions", "/api/admin/advances"],
};

export default function ExpenseTab() {
  return <TransferTab cfg={CFG} />;
}
