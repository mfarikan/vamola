"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type UserTarget = { id: string; email: string; displayName: string };
type UnitTarget = { id: string; code: string; name: string };
type Grant = {
  id: string; userId: string | null; unitId: string | null;
  user: UserTarget | null; unit: UnitTarget | null;
};
type ProtectedDocument = {
  id: string; recordNumber: string; title: string; documentType: string;
  confidentiality: "CONFIDENTIAL" | "RESTRICTED"; updatedAt: string;
  ownerUnit: UnitTarget | null; accessGrants: Grant[];
};

export default function AccessControlPage() {
  const [documents, setDocuments] = useState<ProtectedDocument[]>([]);
  const [users, setUsers] = useState<UserTarget[]>([]);
  const [units, setUnits] = useState<UnitTarget[]>([]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"user" | "unit">("user");
  const [targetId, setTargetId] = useState("");
  const [selectedDocument, setSelectedDocument] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const [d, t] = await Promise.all([fetch("/api/access-control/documents"), fetch("/api/access-control/targets")]);
      const dj = await d.json(), tj = await t.json();
      if (!d.ok) throw new Error(dj.error || "Korunan dokümanlar alınamadı.");
      if (!t.ok) throw new Error(tj.error || "Yetki hedefleri alınamadı.");
      setDocuments(dj.data); setUsers(tj.data.users); setUnits(tj.data.units);
    } catch (e) { setError(e instanceof Error ? e.message : "Erişim verileri alınamadı."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => documents.filter(d =>
    [d.title, d.recordNumber, d.ownerUnit?.name || "", d.confidentiality].join(" ").toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr"))
  ), [documents, query]);

  async function addGrant(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedDocument || !targetId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/documents/" + selectedDocument + "/access-grants", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(kind === "user" ? { userId: targetId } : { unitId: targetId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erişim yetkisi eklenemedi.");
      setTargetId(""); setNotice("Erişim yetkisi kaydedildi."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erişim yetkisi eklenemedi."); }
    finally { setBusy(false); }
  }

  async function removeGrant(documentId: string, grantId: string) {
    if (!window.confirm("Bu erişim yetkisini kaldırmak istiyor musunuz?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/documents/" + documentId + "/access-grants?grantId=" + encodeURIComponent(grantId), { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erişim yetkisi kaldırılamadı.");
      setNotice("Erişim yetkisi kaldırıldı."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erişim yetkisi kaldırılamadı."); }
    finally { setBusy(false); }
  }

  return <main className="detail-shell">
    <div className="detail-top"><Link href="/">← Doküman siciline dön</Link><span className="status">Yönetişim</span></div>
    <header className="detail-header"><span className="eyebrow">VAMOLA · ERİŞİM YÖNETİMİ</span><h1>Gizlilik erişim yetkileri</h1><p>CONFIDENTIAL ve RESTRICTED sınıfındaki kayıtlar için açık kullanıcı veya birim yetkilerini yönetin.</p></header>
    {error && <div className="alert">{error}</div>}
    {notice && <div className="notice">{notice}</div>}
    <section className="panel detail-panel">
      <div className="panel-head"><div><h3>Yetkilendirme ekle</h3><p>Her kayıt için kullanıcı veya organizasyon birimi seçin.</p></div></div>
      <form className="inline-form" onSubmit={addGrant}>
        <label>Doküman<select required value={selectedDocument} onChange={e => setSelectedDocument(e.target.value)}>
          <option value="">Doküman seçin</option>
          {documents.map(d => <option key={d.id} value={d.id}>{d.recordNumber} · {d.title} ({d.confidentiality})</option>)}
        </select></label>
        <div className="form-grid">
          <label>Yetki türü<select value={kind} onChange={e => { setKind(e.target.value as "user" | "unit"); setTargetId(""); }}>
            <option value="user">Kullanıcı</option><option value="unit">Organizasyon birimi</option>
          </select></label>
          <label>{kind === "user" ? "Kullanıcı" : "Organizasyon birimi"}<select required value={targetId} onChange={e => setTargetId(e.target.value)}>
            <option value="">Seçin</option>
            {kind === "user" ? users.map(u => <option key={u.id} value={u.id}>{u.displayName} · {u.email}</option>) : units.map(u => <option key={u.id} value={u.id}>{u.code} · {u.name}</option>)}
          </select></label>
        </div>
        <button className="primary" disabled={busy || !selectedDocument || !targetId}>Erişim yetkisi ver</button>
      </form>
    </section>
    <section className="panel detail-panel">
      <div className="panel-head"><div><h3>Korunan dokümanlar</h3><p>{documents.length} kayıt · Her iki yüksek gizlilik sınıfı için erişim listesi</p></div></div>
      <label>Dokümanlarda ara<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Kayıt no, başlık veya sorumlu birim" /></label>
      {loading ? <p>Yükleniyor…</p> : filtered.length === 0 ? <p>Aramayla eşleşen korunan doküman bulunamadı.</p> : filtered.map(d => <article key={d.id} className="panel detail-panel" style={{ marginTop: 16 }}>
        <div className="panel-head"><div><span className="eyebrow">{d.recordNumber} · {d.confidentiality}</span><h3>{d.title}</h3><p>{d.documentType} · {d.ownerUnit?.name || "Sorumlu birim atanmamış"}</p></div><span className="status">{d.accessGrants.length} yetki</span></div>
        {d.accessGrants.length === 0 ? <p>Henüz açık erişim yetkisi tanımlanmamış. Bu kayda hiçbir kullanıcı otomatik olarak erişemez.</p> : <ul className="simple-list">
          {d.accessGrants.map(g => <li key={g.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <span>{g.user ? "Kullanıcı: " + g.user.displayName + " · " + g.user.email : "Birim: " + (g.unit?.code || "") + " · " + (g.unit?.name || "")}</span>
            <button className="subtle" disabled={busy} onClick={() => void removeGrant(d.id, g.id)}>Yetkiyi kaldır</button>
          </li>)}
        </ul>}
      </article>)}
    </section>
  </main>;
}
