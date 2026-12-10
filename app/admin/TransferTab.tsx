"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { BANKS, bankName, money, parseNumber, vietQrPayload } from "../../lib/billing";
import { normRotation } from "../../lib/transfer";
import { cld } from "../../lib/image";
import { api, btn, card, input, label, smallBtn, td, th, todayVN } from "./hoa-don/ui";

/** Cấu hình 1 thẻ chuyển khoản (Hoa hồng môi giới, Chi phí…). */
export type TransferConfig = {
  /** API danh sách, vd. "/api/admin/commissions". */
  endpoint: string;
  /** Tên trường mô tả khoản chuyển trong DB, vd. "room". */
  subject: string;
  subjectLabel: string;
  subjectHeader: string;
  subjectPlaceholder: string;
  /** Tạo nội dung chuyển khoản từ trường mô tả. */
  note: (s: string) => string;
  title: string;
  /** Tên 1 khoản, vd. "khoản hoa hồng" — dùng trong thông báo. */
  noun: string;
  /** Các API khác để tra tên người nhận theo STK (dùng chung giữa các thẻ). */
  nameSources?: string[];
};

type Commission = {
  _id: string;
  [subject: string]: any;
  bankBin: string;
  bankAccount: string;
  accountName: string;
  amount: number;
  note: string;
  paidAt: string;
  proofUrl: string;
  proofRotation?: number;
};

const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "df717ylr1";
const EMPTY = { bankBin: BANKS[0].bin, bankAccount: "", accountName: "", subject: "", amount: "", paidAt: todayVN() };

/** Upload ảnh chụp chuyển khoản lên Cloudinary (giống trang đăng tin), trả về URL. */
async function uploadProof(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Chỉ nhận file ảnh");
  if (file.size > 10_000_000) throw new Error("Ảnh quá lớn (tối đa 10MB)");
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", "ml_default");
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) throw new Error(data.error?.message || "Lỗi upload ảnh");
  return data.secure_url;
}

/** Ngày dạng yyyy-mm-dd (giờ VN) cho ô chọn ngày. */
function dateInput(s: string) {
  const d = new Date(s);
  return isNaN(d.getTime()) ? todayVN() : d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
}

function fmtDate(s: string) {
  const d = new Date(s);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

/** Lấy ảnh đầu tiên trong danh sách file (kéo thả / dán / chọn). */
function firstImage(files: FileList | null | undefined): File | null {
  return (files && Array.from(files).find((x) => x.type.startsWith("image/"))) || null;
}

/** Đọc ảnh trong clipboard qua nút bấm (Clipboard API). null nếu clipboard không có ảnh. */
async function readClipboardImage(): Promise<File | null> {
  if (!navigator.clipboard?.read) throw new Error("Trình duyệt không hỗ trợ nút dán — hãy bấm Ctrl+V");
  let items: ClipboardItems;
  try {
    items = await navigator.clipboard.read();
  } catch {
    throw new Error("Trình duyệt chưa cho đọc clipboard — hãy cho phép, hoặc bấm Ctrl+V");
  }
  for (const item of items) {
    const type = item.types.find((t) => t.startsWith("image/"));
    if (type) {
      const blob = await item.getType(type);
      return new File([blob], `chuyen-khoan.${type.split("/")[1] || "png"}`, { type });
    }
  }
  return null;
}

/* ─── Khung xem ảnh lớn: nút đóng, xoay trái/phải 90°, tự lưu góc xoay ─── */
function ProofViewer({ url, rotation, onRotate, onClose }: {
  url: string;
  rotation: number;
  onRotate?: (deg: number) => Promise<void> | void;
  onClose: () => void;
}) {
  const [deg, setDeg] = useState(rotation); // không chuẩn hóa → xoay mượt qua 360°
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rotate = (d: number) => {
    const next = deg + d;
    setDeg(next);
    if (!onRotate) return;
    // Bấm xoay liên tục → chỉ lưu 1 lần sau khi dừng tay
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await onRotate(normRotation(next)); setStatus("saved"); } catch { setStatus("error"); }
    }, 500);
  };
  const rotateRef = useRef(rotate);
  useEffect(() => { rotateRef.current = rotate; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") rotateRef.current(-90);
      else if (e.key === "ArrowRight") rotateRef.current(90);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  const sideways = normRotation(deg) % 180 !== 0;
  const bar: React.CSSProperties = { ...smallBtn, background: "#222", fontSize: 15, padding: "8px 14px" };

  return createPortal(
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.88)", display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      <img
        src={cld(url, { w: 1600 })}
        alt="Ảnh chuyển khoản"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: sideways ? "80vh" : "92vw", maxHeight: sideways ? "92vw" : "80vh",
          transform: `rotate(${deg}deg)`, transition: "transform .25s ease", borderRadius: 6,
          boxShadow: "0 10px 40px rgba(0,0,0,.6)", background: "#fff",
        }}
      />
      <button type="button" onClick={onClose} title="Đóng (Esc)" aria-label="Đóng"
        style={{ position: "fixed", top: 16, right: 16, width: 44, height: 44, borderRadius: "50%", border: "1px solid #444", background: "#222", color: "#fff", fontSize: 22, cursor: "pointer" }}>
        ✕
      </button>
      <div onClick={(e) => e.stopPropagation()}
        style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", display: "flex", gap: 8, alignItems: "center", background: "rgba(17,17,17,.9)", border: "1px solid #333", borderRadius: 12, padding: 8 }}>
        <button type="button" onClick={() => rotate(-90)} style={bar} title="Xoay trái 90° (phím ←)">⟲ Xoay trái</button>
        <button type="button" onClick={() => rotate(90)} style={bar} title="Xoay phải 90° (phím →)">⟳ Xoay phải</button>
        <span style={{ fontSize: 12, minWidth: 70, textAlign: "center", color: status === "error" ? "#ff8a8a" : status === "saved" ? "#4ade80" : "#888" }}>
          {status === "saving" ? "Đang lưu…" : status === "saved" ? "✓ Đã lưu" : status === "error" ? "Lỗi lưu" : ""}
        </span>
        <button type="button" onClick={onClose} style={bar}>Đóng</button>
      </div>
    </div>,
    document.body,
  );
}

/* ─── Ô ảnh: kéo thả ảnh vào, bấm để chọn, Ctrl+V hoặc nút "Dán ảnh" để dán từ clipboard ─── */
function ProofDrop({ url, rotation = 0, onRotate, onFile, onRemove, onError, onHover, busy, compact }: {
  url: string;
  rotation?: number;
  /** Lưu góc xoay mới (0/90/180/270). */
  onRotate?: (deg: number) => Promise<void> | void;
  onFile: (f: File) => void;
  onRemove?: () => void;
  onError: (msg: string) => void;
  /** Rê chuột vào/ra — để Ctrl+V dán vào đúng ô đang trỏ. */
  onHover?: (active: boolean) => void;
  busy: boolean;
  compact?: boolean;
}) {
  const [over, setOver] = useState(false);
  const [hover, setHover] = useState(false);
  const [viewing, setViewing] = useState(false);
  const closeViewer = useCallback(() => setViewing(false), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const pick = (files: FileList | null | undefined) => {
    const f = firstImage(files);
    if (f) onFile(f);
  };
  const pasteBtn = async () => {
    try {
      const f = await readClipboardImage();
      if (f) onFile(f);
      else onError("Clipboard chưa có ảnh — hãy chụp màn hình / copy ảnh trước");
    } catch (e: any) {
      onError(e.message);
    }
  };
  const size = compact ? 72 : 160;
  const square = compact || Boolean(url); // có ảnh → ô vuông để xoay vừa khung
  const open = () => { if (busy) return; if (url) setViewing(true); else fileRef.current?.click(); };
  const hot = over || (compact && hover);

  return (
    <div
      style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}
      onMouseEnter={() => { setHover(true); onHover?.(true); }}
      onMouseLeave={() => { setHover(false); onHover?.(false); }}
    >
      <div
        tabIndex={0}
        role="button"
        title={url ? "Bấm để xem ảnh" : compact ? "Kéo ảnh vào, bấm để chọn, hoặc trỏ chuột vào đây rồi Ctrl+V để dán" : "Kéo ảnh vào, bấm để chọn, hoặc Ctrl+V để dán"}
        onClick={open}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) pick(e.dataTransfer.files); }}
        style={{
          width: square ? size : "100%", maxWidth: square ? size : 360, height: size,
          border: `2px ${url && !over ? "solid" : "dashed"} ${hot ? "#ff9800" : "#444"}`, borderRadius: 10,
          background: hot ? "#2a1d05" : "#181818", cursor: busy ? "wait" : url ? "zoom-in" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
          position: "relative", outline: "none", flexShrink: 0,
        }}
      >
        {url ? (
          <img src={cld(url, { w: compact ? 160 : 480 })} alt="Ảnh chuyển khoản" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: busy ? 0.4 : 1, transform: `rotate(${rotation}deg)` }} />
        ) : (
          <div style={{ textAlign: "center", color: "#888", fontSize: compact ? 11 : 13, padding: 6 }}>
            <div style={{ fontSize: compact ? 20 : 30 }}>{busy ? "⏳" : "📷"}</div>
            {busy ? "Đang tải…" : compact ? (hover ? "Ctrl+V" : "Thả ảnh") : <>Kéo thả ảnh chuyển khoản vào đây<br />hoặc bấm để chọn · Ctrl+V để dán</>}
          </div>
        )}
        {url && busy && <div style={{ position: "absolute", fontSize: 24 }}>⏳</div>}
        <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }}
          onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      </div>
      {!busy && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <button type="button" onClick={pasteBtn} style={smallBtn} title="Dán ảnh đang có trong clipboard">📋 Dán ảnh</button>
          {url && (
            <>
              <button type="button" onClick={() => setViewing(true)} style={smallBtn}>🔍 Xem</button>
              <button type="button" onClick={() => fileRef.current?.click()} style={smallBtn}>🔄 Đổi ảnh</button>
              {onRemove && <button type="button" onClick={onRemove} style={{ ...smallBtn, color: "#ff8a8a" }}>✕ Xóa ảnh</button>}
            </>
          )}
        </div>
      )}
      {viewing && url && <ProofViewer url={url} rotation={rotation} onRotate={onRotate} onClose={closeViewer} />}
    </div>
  );
}

export default function TransferTab({ cfg }: { cfg: TransferConfig }) {
  const { endpoint, noun } = cfg;
  const subj = (c: Commission): string => c[cfg.subject] ?? "";
  const [list, setList] = useState<Commission[] | null>(null);
  const [others, setOthers] = useState<Commission[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY);
  // Tên người nhận do máy tự điền (người dùng tự gõ thì không ghi đè nữa)
  const [nameAuto, setNameAuto] = useState(false);
  // Dòng đang sửa (null = đang tạo mới)
  const [editing, setEditing] = useState<Commission | null>(null);
  const formTop = useRef<HTMLDivElement>(null);
  const [proof, setProof] = useState("");
  const [proofRotation, setProofRotation] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [qr, setQr] = useState({ payload: "", svg: "" });
  const [copied, setCopied] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      setList(await api<Commission[]>(endpoint));
    } catch (e: any) {
      setError(e.message);
    }
  }, [endpoint]);
  useEffect(() => { load(); }, [load]);

  // Danh sách của các thẻ khác — chỉ để tra tên người nhận, lỗi thì bỏ qua
  const sources = (cfg.nameSources ?? []).join(",");
  useEffect(() => {
    if (!sources) return;
    let alive = true;
    Promise.all(sources.split(",").map((u) => api<Commission[]>(u).catch(() => [] as Commission[])))
      .then((ls) => { if (alive) setOthers(ls.flat()); });
    return () => { alive = false; };
  }, [sources]);

  // STK → tên người nhận, lấy từ các lần chuyển trước (mới nhất trước)
  const names = useMemo(() => {
    const byBank = new Map<string, string>();
    const byAccount = new Map<string, { bankBin: string; name: string }>();
    const all = [...(list ?? []), ...others].sort((a, b) => +new Date(b.paidAt) - +new Date(a.paidAt));
    for (const c of all) {
      if (!c.accountName) continue;
      const k = `${c.bankBin}|${c.bankAccount}`;
      if (!byBank.has(k)) byBank.set(k, c.accountName);
      if (!byAccount.has(c.bankAccount)) byAccount.set(c.bankAccount, { bankBin: c.bankBin, name: c.accountName });
    }
    return { byBank, byAccount };
  }, [list, others]);

  /** Đổi ngân hàng / STK → tự điền tên người nhận (và ngân hàng) nếu đã từng chuyển cho STK này. */
  const setBank = (k: "bankBin" | "bankAccount", v: string) => {
    const next = { ...form, [k]: v };
    if (!form.accountName || nameAuto) { // tên do người dùng gõ → giữ nguyên
      const acc = next.bankAccount.replace(/\s/g, "");
      let name = names.byBank.get(`${next.bankBin}|${acc}`) ?? "";
      if (!name && k === "bankAccount") {
        const hit = names.byAccount.get(acc);
        if (hit) { name = hit.name; next.bankBin = hit.bankBin; }
      }
      next.accountName = name;
      setNameAuto(Boolean(name));
    }
    setForm(next);
  };

  const set = (k: keyof typeof EMPTY, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const account = form.bankAccount.replace(/\s/g, "");
  const subject = form.subject.trim();
  const note = subject ? cfg.note(subject) : "";
  const amount = parseNumber(form.amount);
  const ready = Boolean(form.bankBin && account && subject);
  // Có ảnh chuyển khoản là lưu được, thông tin điền sau
  const canSave = ready || Boolean(proof) || Boolean(editing);

  // Vẽ mã VietQR ngay khi đủ ngân hàng + STK + mô tả khoản chuyển
  const payload = ready ? vietQrPayload({ bin: form.bankBin, account, amount, note }) : "";
  useEffect(() => {
    if (!payload) return;
    let alive = true;
    QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
      .then((svg) => { if (alive) setQr({ payload, svg }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [payload]);
  const qrSvg = payload && qr.payload === payload ? qr.svg : "";

  // Người nhận đã chuyển trước đây → bấm để điền nhanh
  const recipients = useMemo(() => {
    const seen = new Map<string, Commission>();
    for (const c of list ?? []) {
      if (!c.bankAccount) continue;
      const k = `${c.bankBin}|${c.bankAccount}`;
      if (!seen.has(k)) seen.set(k, c);
    }
    return Array.from(seen.values()).slice(0, 8);
  }, [list]);

  const onProofFile = async (f: File) => {
    setUploading(true);
    setError("");
    try { setProof(await uploadProof(f)); setProofRotation(0); } catch (e: any) { setError(e.message); }
    finally { setUploading(false); }
  };

  const resetForm = () => {
    setForm({ ...EMPTY, paidAt: todayVN() });
    setNameAuto(false);
    setProof("");
    setProofRotation(0);
    setEditing(null);
  };

  /** Mở 1 dòng đã lưu lên form để điền / sửa thông tin. */
  const startEdit = (c: Commission) => {
    setForm({
      bankBin: c.bankBin || BANKS[0].bin,
      bankAccount: c.bankAccount || "",
      accountName: c.accountName || "",
      subject: subj(c),
      amount: c.amount ? String(c.amount) : "",
      paidAt: dateInput(c.paidAt),
    });
    setNameAuto(false);
    setProof(c.proofUrl || "");
    setProofRotation(c.proofRotation ?? 0);
    setEditing(c);
    setError("");
    formTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError("");
    try {
      const { subject: _s, ...rest } = form;
      const json = { ...rest, [cfg.subject]: subject, bankAccount: account, amount, proofUrl: proof, proofRotation };
      if (editing) {
        const doc = await api<Commission>(`${endpoint}/${editing._id}`, { method: "PATCH", json });
        setList((l) => (l ?? []).map((c) => (c._id === doc._id ? doc : c)));
      } else {
        const doc = await api<Commission>(endpoint, { method: "POST", json });
        setList((l) => [doc, ...(l ?? [])]);
      }
      resetForm();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const patchRow = async (id: string, json: Partial<Commission>) => {
    const doc = await api<Commission>(`${endpoint}/${id}`, { method: "PATCH", json });
    setList((l) => (l ?? []).map((c) => (c._id === id ? doc : c)));
  };

  const onRowFile = async (c: Commission, f: File) => {
    setRowBusy(c._id);
    setError("");
    try { await patchRow(c._id, { proofUrl: await uploadProof(f) }); } catch (e: any) { setError(e.message); }
    finally { setRowBusy(null); }
  };

  const removeRowProof = async (c: Commission) => {
    if (!confirm(`Xóa ảnh chuyển khoản của "${subj(c)}"?`)) return;
    setRowBusy(c._id);
    try { await patchRow(c._id, { proofUrl: "" }); } catch (e: any) { setError(e.message); }
    finally { setRowBusy(null); }
  };

  const removeRow = async (c: Commission) => {
    if (!confirm(`Xóa ${noun} "${subj(c)}" (${fmtDate(c.paidAt)}) khỏi danh sách?`)) return;
    try {
      await api(`${endpoint}/${c._id}`, { method: "DELETE" });
      setList((l) => (l ?? []).filter((x) => x._id !== c._id));
      if (editing?._id === c._id) resetForm();
    } catch (e: any) {
      setError(e.message);
    }
  };

  // Ctrl+V ở bất cứ đâu trong thẻ: dán vào ô ảnh của dòng đang trỏ chuột, không thì vào ô ảnh của form
  const hoverRow = useRef<Commission | null>(null);
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = firstImage(e.clipboardData?.files);
      if (!f) return;
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && e.clipboardData?.types.includes("text/plain");
      if (typing) return; // đang dán chữ vào ô nhập
      e.preventDefault();
      const row = hoverRow.current;
      if (row) { if (rowBusy !== row._id) onRowFile(row, f); }
      else if (!uploading) onProofFile(f);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const copyNote = async () => {
    try { await navigator.clipboard.writeText(note); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };

  const q = search.trim().toLowerCase();
  const shown = (list ?? []).filter((c) =>
    !q || subj(c).toLowerCase().includes(q) || c.bankAccount.includes(q) || c.accountName.toLowerCase().includes(q));
  const total = shown.reduce((s, c) => s + (c.amount || 0), 0);
  const missingProof = shown.filter((c) => !c.proofUrl).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && (
        <div style={{ background: "#3a1111", color: "#ff8a8a", padding: 12, borderRadius: 8 }}>
          {error} <button onClick={() => setError("")} style={{ ...btn("transparent", "#ff8a8a"), padding: 0 }}>✕</button>
        </div>
      )}

      {/* ═══ 1. Tạo mã QR chuyển khoản ═══ */}
      <div ref={formTop} style={{ ...card, display: "flex", gap: 20, flexWrap: "wrap", scrollMarginTop: 16, ...(editing ? { outline: "2px solid #ff9800" } : {}) }}>
        <div style={{ flex: "1 1 340px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0, color: "#ff9800" }}>
              {editing ? `✏️ Sửa: ${subj(editing) || "khoản chưa điền"} (${fmtDate(editing.paidAt)})` : cfg.title}
            </h3>
            {editing && <button type="button" onClick={resetForm} style={smallBtn}>✕ Hủy sửa</button>}
          </div>

          {recipients.length > 0 && (
            <div>
              <span style={label}>Người nhận gần đây</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {recipients.map((r) => (
                  <button key={r._id} type="button" style={smallBtn}
                    onClick={() => { setForm((f) => ({ ...f, bankBin: r.bankBin, bankAccount: r.bankAccount, accountName: r.accountName })); setNameAuto(true); }}>
                    {r.accountName || r.bankAccount} · {bankName(r.bankBin) || r.bankBin}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label style={label}>Ngân hàng</label>
            <select value={form.bankBin} onChange={(e) => setBank("bankBin", e.target.value)} style={input}>
              {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 160px" }}>
              <label style={label}>Số tài khoản *</label>
              <input value={form.bankAccount} onChange={(e) => setBank("bankAccount", e.target.value)} inputMode="numeric" placeholder="vd. 0123456789" style={input} />
            </div>
            <div style={{ flex: "1 1 160px" }}>
              <label style={label}>
                Tên người nhận (không bắt buộc)
                {nameAuto && form.accountName && <span style={{ color: "#4ade80", marginLeft: 6 }}>✓ tự điền</span>}
              </label>
              <input value={form.accountName} onChange={(e) => { set("accountName", e.target.value); setNameAuto(false); }} placeholder="vd. NGUYEN VAN A" style={input} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 120px" }}>
              <label style={label}>{cfg.subjectLabel} *</label>
              <input value={form.subject} onChange={(e) => set("subject", e.target.value)} placeholder={cfg.subjectPlaceholder} style={input} />
            </div>
            <div style={{ flex: "1 1 120px" }}>
              <label style={label}>Số tiền (không bắt buộc)</label>
              <input value={form.amount ? money(amount) : ""} onChange={(e) => set("amount", e.target.value)} inputMode="numeric" placeholder="vd. 1,500,000" style={input} />
            </div>
            <div style={{ flex: "1 1 120px" }}>
              <label style={label}>Ngày chuyển</label>
              <input type="date" value={form.paidAt} onChange={(e) => set("paidAt", e.target.value)} style={input} />
            </div>
          </div>

          <div>
            <span style={label}>Ảnh chụp đã chuyển khoản (có thể thêm sau)</span>
            <ProofDrop url={proof} rotation={proofRotation} onRotate={setProofRotation} busy={uploading} onFile={onProofFile} onRemove={() => setProof("")} onError={setError} />
          </div>
        </div>

        <div style={{ flex: "0 1 300px", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          {ready && qrSvg ? (
            <>
              <div style={{ color: "#4ade80", fontWeight: 700 }}>{bankName(form.bankBin)}</div>
              <div style={{ width: 240, height: 240, background: "#fff", padding: 8, borderRadius: 10 }} dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <div style={{ textAlign: "center", fontSize: 14 }}>
                <div style={{ fontWeight: 700 }}>{account}</div>
                {form.accountName && <div style={{ color: "#aaa" }}>{form.accountName.toUpperCase()}</div>}
                {amount > 0 && <div style={{ color: "#ff9800", fontWeight: 700, fontSize: 18 }}>{money(amount)} đ</div>}
              </div>
              <div style={{ background: "#1a1a1a", border: "1px solid #333", borderRadius: 8, padding: "8px 10px", textAlign: "center", width: "100%", boxSizing: "border-box" }}>
                <div style={{ fontSize: 11, color: "#888" }}>Nội dung chuyển khoản</div>
                <div style={{ fontWeight: 700, wordBreak: "break-word" }}>{note}</div>
                <button type="button" onClick={copyNote} style={{ ...smallBtn, marginTop: 6 }}>{copied ? "✓ Đã chép" : "📋 Chép nội dung"}</button>
              </div>
              <button onClick={save} disabled={saving || uploading} style={{ ...btn("#28a745"), width: "100%", opacity: saving || uploading ? 0.6 : 1 }}>
                {saving ? "Đang lưu…" : uploading ? "Đang tải ảnh…" : editing ? "💾 Lưu thay đổi" : "✅ Đã chuyển — lưu vào danh sách"}
              </button>
            </>
          ) : (
            <div style={{ width: 240, height: 240, border: "2px dashed #333", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#666", padding: 20, boxSizing: "border-box" }}>
              Nhập số tài khoản, chọn ngân hàng và {cfg.subjectLabel.toLowerCase()} để hiện mã QR
            </div>
          )}
          {!(ready && qrSvg) && canSave && (
            <button onClick={save} disabled={saving || uploading} style={{ ...btn("#28a745"), width: "100%", opacity: saving || uploading ? 0.6 : 1 }}>
              {saving ? "Đang lưu…" : uploading ? "Đang tải ảnh…" : editing ? "💾 Lưu thay đổi" : "💾 Lưu ảnh — điền thông tin sau"}
            </button>
          )}
        </div>
      </div>

      {/* ═══ 2. Danh sách đã chuyển ═══ */}
      <div style={{ ...card, padding: 0, overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: 14 }}>
          <h3 style={{ margin: 0 }}>
            📒 Đã chuyển ({shown.length}) · <span style={{ color: "#ff9800" }}>{money(total)} đ</span>
            {missingProof > 0 && <span style={{ color: "#fbbf24", fontSize: 13, fontWeight: 400, marginLeft: 8 }}>· {missingProof} khoản chưa có ảnh</span>}
          </h3>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`🔍 Tìm ${cfg.subjectHeader.toLowerCase()}, STK, tên…`} style={{ ...input, width: 240 }} />
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
            <thead>
              <tr>
                <th style={th}>Ngày</th>
                <th style={th}>{cfg.subjectHeader}</th>
                <th style={th}>Người nhận</th>
                <th style={{ ...th, textAlign: "right" }}>Số tiền</th>
                <th style={th}>Nội dung CK</th>
                <th style={th}>Ảnh chuyển khoản</th>
                <th style={th}></th>
              </tr>
            </thead>
            <tbody>
              {list === null ? (
                <tr><td colSpan={7} style={{ ...td, color: "#666" }}>Đang tải…</td></tr>
              ) : shown.length === 0 ? (
                <tr><td colSpan={7} style={{ ...td, color: "#666" }}>{q ? "Không tìm thấy." : `Chưa có ${noun} nào.`}</td></tr>
              ) : shown.map((c) => (
                <tr key={c._id} style={editing?._id === c._id ? { background: "#2a1d05" } : undefined}>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtDate(c.paidAt)}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{subj(c) || <span style={{ color: "#fbbf24", fontWeight: 400 }}>chưa điền</span>}</td>
                  <td style={td}>
                    <div>{c.accountName || <span style={{ color: "#666" }}>—</span>}</div>
                    {c.bankAccount && <div style={{ color: "#888", fontSize: 13 }}>{bankName(c.bankBin) || c.bankBin} · {c.bankAccount}</div>}
                  </td>
                  <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>{c.amount ? `${money(c.amount)} đ` : <span style={{ color: "#666" }}>—</span>}</td>
                  <td style={{ ...td, color: "#aaa", fontSize: 13 }}>{c.note}</td>
                  <td style={td}>
                    <ProofDrop compact url={c.proofUrl} rotation={c.proofRotation ?? 0} onRotate={(deg) => patchRow(c._id, { proofRotation: deg })} busy={rowBusy === c._id} onFile={(f) => onRowFile(c, f)} onRemove={() => removeRowProof(c)} onError={setError}
                      onHover={(a) => { hoverRow.current = a ? c : (hoverRow.current?._id === c._id ? null : hoverRow.current); }} />
                  </td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>
                    <button onClick={() => startEdit(c)} title="Sửa / điền thông tin" style={{ ...smallBtn, marginRight: 4 }}>✏️</button>
                    <button onClick={() => removeRow(c)} title="Xóa khỏi danh sách" style={{ ...smallBtn, color: "#ff8a8a" }}>🗑</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
