"use client";
import { commissionNote } from "../../lib/commission";
import TransferTab, { type TransferConfig } from "./TransferTab";

const CFG: TransferConfig = {
  endpoint: "/api/admin/commissions",
  subject: "room",
  subjectLabel: "Số phòng",
  subjectHeader: "Phòng",
  subjectPlaceholder: "vd. 102 NTL",
  note: commissionNote,
  title: "💸 Chuyển hoa hồng môi giới",
  noun: "khoản hoa hồng",
  nameSources: ["/api/admin/expenses", "/api/admin/advances"],
};

export default function CommissionTab() {
  return <TransferTab cfg={CFG} />;
}
