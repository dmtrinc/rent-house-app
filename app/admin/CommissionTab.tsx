"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { BANKS, bankName, money, parseNumber, vietQrPayload } from "../../lib/billing";
import { commissionNote } from "../../lib/commission";
import { cld } from "../../lib/image";
import { api, btn, card, input, label, smallBtn, td, th, todayVN } from "./hoa-don/ui";

type Commission = {
  _id: string;
  room: string;
  bankBin: string;
  bankAccount: string;
  accountName: string;
  amount: number;
  note: string;
  paidAt: string;
  proofUrl: string;
};

const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "df717ylr1";
const EMPTY = { bankBin: BANKS[0].bin, bankAccount: "", accountName: "", room: "", amount: "", paidAt: todayVN() };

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

/* ─── Ô ảnh: kéo thả ảnh vào, bấm để chọn, Ctrl+V hoặc nút "Dán ảnh" để dán từ clipboard ─── */
function ProofDrop({ url, onFile, onRemove, onError, onHover, busy, compact }: {
  url: string;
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
        title={compact ? "Kéo ảnh vào, bấm để chọn, hoặc trỏ chuột vào đây rồi Ctrl+V để dán" : "Kéo ảnh vào, bấm để chọn, hoặc Ctrl+V để dán"}
        onClick={() => !busy && fileRef.current?.click()}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) pick(e.dataTransfer.files); }}
        style={{
          width: compact ? size : "100%", maxWidth: compact ? size : 360, height: size,
          border: `2px dashed ${hot ? "#ff9800" : "#444"}`, borderRadius: 10,
          background: hot ? "#2a1d05" : "#181818", cursor: busy ? "wait" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
          position: "relative", outline: "none", flexShrink: 0,
        }}
      >
        {url ? (
          <img src={cld(url, { w: compact ? 160 : 480 })} alt="Ảnh chuyển khoản" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: busy ? 0.4 : 1 }} />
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
              <a href={url} target="_blank" rel="noreferrer" style={{ ...smallBtn, textDecoration: "none", textAlign: "center" }}>🔍 Xem</a>
              <button type="button" onClick={() => fileRef.current?.click()} style={smallBtn}>🔄 Đổi ảnh</button>
              {onRemove && <button type="button" onClick={onRemove} style={{ ...smallBtn, color: "#ff8a8a" }}>✕ Xóa ảnh</button>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function CommissionTab() {
  const [list, setList] = useState<Commission[] | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [proof, setProof] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [qr, setQr] = useState({ payload: "", svg: "" });
  const [copied, setCopied] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      setList(await api<Commission[]>("/api/admin/commissions"));
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const set = (k: keyof typeof EMPTY, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const account = form.bankAccount.replace(/\s/g, "");
  const room = form.room.trim();
  const note = room ? commissionNote(room) : "";
  const amount = parseNumber(form.amount);
  const ready = Boolean(form.bankBin && account && room);

  // Vẽ mã VietQR ngay khi đủ ngân hàng + STK + số phòng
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
      const k = `${c.bankBin}|${c.bankAccount}`;
      if (!seen.has(k)) seen.set(k, c);
    }
    return Array.from(seen.values()).slice(0, 8);
  }, [list]);

  const onProofFile = async (f: File) => {
    setUploading(true);
    setError("");
    try { setProof(await uploadProof(f)); } catch (e: any) { setError(e.message); }
    finally { setUploading(false); }
  };

  const save = async () => {
    if (!ready) return;
    setSaving(true);
    setError("");
    try {
      const doc = await api<Commission>("/api/admin/commissions", {
        method: "POST",
        json: { ...form, bankAccount: account, room, amount, proofUrl: proof },
      });
      setList((l) => [doc, ...(l ?? [])]);
      setForm({ ...EMPTY, paidAt: todayVN() });
      setProof("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const patchRow = async (id: string, json: Partial<Commission>) => {
    const doc = await api<Commission>(`/api/admin/commissions/${id}`, { method: "PATCH", json });
    setList((l) => (l ?? []).map((c) => (c._id === id ? doc : c)));
  };

  const onRowFile = async (c: Commission, f: File) => {
    setRowBusy(c._id);
    setError("");
    try { await patchRow(c._id, { proofUrl: await uploadProof(f) }); } catch (e: any) { setError(e.message); }
    finally { setRowBusy(null); }
  };

  const removeRowProof = async (c: Commission) => {
    if (!confirm(`Xóa ảnh chuyển khoản của phòng ${c.room}?`)) return;
    setRowBusy(c._id);
    try { await patchRow(c._id, { proofUrl: "" }); } catch (e: any) { setError(e.message); }
    finally { setRowBusy(null); }
  };

  const removeRow = async (c: Commission) => {
    if (!confirm(`Xóa khoản hoa hồng phòng ${c.room} (${fmtDate(c.paidAt)}) khỏi danh sách?`)) return;
    try {
      await api(`/api/admin/commissions/${c._id}`, { method: "DELETE" });
      setList((l) => (l ?? []).filter((x) => x._id !== c._id));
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
    !q || c.room.toLowerCase().includes(q) || c.bankAccount.includes(q) || c.accountName.toLowerCase().includes(q));
  const total = shown.reduce((s, c) => s + (c.amount || 0), 0);
  const missingProof = shown.filter((c) => !c.proofUrl).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && (
        <div style={{ background: "#3a1111", color: "#ff8a8a", padding: 12, borderRadius: 8 }}>
          {error} <button onClick={() => setError("")} style={{ ...btn("transparent", "#ff8a8a"), padding: 0 }}>✕</button>
        </div>
      )}

      {/* ═══ 1. Tạo mã QR chuyển hoa hồng ═══ */}
      <div style={{ ...card, display: "flex", gap: 20, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 340px", display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ margin: 0, color: "#ff9800" }}>💸 Chuyển hoa hồng môi giới</h3>

          {recipients.length > 0 && (
            <div>
              <span style={label}>Người nhận gần đây</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {recipients.map((r) => (
                  <button key={r._id} type="button" style={smallBtn}
                    onClick={() => setForm((f) => ({ ...f, bankBin: r.bankBin, bankAccount: r.bankAccount, accountName: r.accountName }))}>
                    {r.accountName || r.bankAccount} · {bankName(r.bankBin) || r.bankBin}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label style={label}>Ngân hàng</label>
            <select value={form.bankBin} onChange={(e) => set("bankBin", e.target.value)} style={input}>
              {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 160px" }}>
              <label style={label}>Số tài khoản *</label>
              <input value={form.bankAccount} onChange={(e) => set("bankAccount", e.target.value)} inputMode="numeric" placeholder="vd. 0123456789" style={input} />
            </div>
            <div style={{ flex: "1 1 160px" }}>
              <label style={label}>Tên người nhận (không bắt buộc)</label>
              <input value={form.accountName} onChange={(e) => set("accountName", e.target.value)} placeholder="vd. NGUYEN VAN A" style={input} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 120px" }}>
              <label style={label}>Số phòng *</label>
              <input value={form.room} onChange={(e) => set("room", e.target.value)} placeholder="vd. 102 NTL" style={input} />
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
            <ProofDrop url={proof} busy={uploading} onFile={onProofFile} onRemove={() => setProof("")} onError={setError} />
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
                {saving ? "Đang lưu…" : uploading ? "Đang tải ảnh…" : "✅ Đã chuyển — lưu vào danh sách"}
              </button>
            </>
          ) : (
            <div style={{ width: 240, height: 240, border: "2px dashed #333", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#666", padding: 20, boxSizing: "border-box" }}>
              Nhập số tài khoản, chọn ngân hàng và số phòng để hiện mã QR
            </div>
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
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Tìm phòng, STK, tên…" style={{ ...input, width: 240 }} />
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
            <thead>
              <tr>
                <th style={th}>Ngày</th>
                <th style={th}>Phòng</th>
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
                <tr><td colSpan={7} style={{ ...td, color: "#666" }}>{q ? "Không tìm thấy." : "Chưa có khoản hoa hồng nào."}</td></tr>
              ) : shown.map((c) => (
                <tr key={c._id}>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtDate(c.paidAt)}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{c.room}</td>
                  <td style={td}>
                    <div>{c.accountName || <span style={{ color: "#666" }}>—</span>}</div>
                    <div style={{ color: "#888", fontSize: 13 }}>{bankName(c.bankBin) || c.bankBin} · {c.bankAccount}</div>
                  </td>
                  <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>{c.amount ? `${money(c.amount)} đ` : <span style={{ color: "#666" }}>—</span>}</td>
                  <td style={{ ...td, color: "#aaa", fontSize: 13 }}>{c.note}</td>
                  <td style={td}>
                    <ProofDrop compact url={c.proofUrl} busy={rowBusy === c._id} onFile={(f) => onRowFile(c, f)} onRemove={() => removeRowProof(c)} onError={setError}
                      onHover={(a) => { hoverRow.current = a ? c : (hoverRow.current?._id === c._id ? null : hoverRow.current); }} />
                  </td>
                  <td style={td}>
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
