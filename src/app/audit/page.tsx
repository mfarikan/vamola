"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type AuditRow = {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actorId: string | null;
  details: unknown;
  createdAt: string;
  document: { id: string; title: string; recordNumber: string; legacyId: string | null } | null;
};
type Result = { data: AuditRow[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
const actionLabels: Record<string,string> = {
  CREATED:"Kayıt oluşturuldu", UPDATED:"Metadata güncellendi", STATUS_CHANGED:"Durum değiştirildi",
  VERSION_CREATED:"Sürüm eklendi", EXTERNAL_REFERENCE_ADDED:"Dış kaynak eklendi",
  APPROVAL_TASK_CREATED:"Onay görevi oluşturuldu", APPROVAL_DECIDED:"Onay kararı verildi",
  RETENTION_EVENT_CREATED:"Saklama olayı kaydedildi", UNIT_CREATED:"Birim oluşturuldu",
  UNIT_UPDATED:"Birim güncellendi", UNIT_DEACTIVATED:"Birim pasifleştirildi",
  UNIT_REACTIVATED:"Birim yeniden etkinleştirildi", LEGACY_IMPORT_CREATED:"Eski envanterden aktarıldı"
};

export default function AuditPage() {
  const [result,setResult] = useState<Result|null>(null);
  const [page,setPage] = useState(1);
  const [action,setAction] = useState("");
  const [entityType,setEntityType] = useState("");
  const [from,setFrom] = useState("");
  const [to,setTo] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const query = new URLSearchParams({ page:String(page), pageSize:"50" });
      if(action) query.set("action",action);
      if(entityType) query.set("entityType",entityType);
      if(from) query.set("from",from+"T00:00:00.000Z");
      if(to) query.set("to",to+"T23:59:59.999Z");
      const response = await fetch("/api/audit?"+query.toString());
      const body = await response.json();
      if(!response.ok) throw new Error(body.error || "Denetim kayıtları alınamadı.");
      setResult(body);
    } catch(e) { setError(e instanceof Error ? e.message : "Denetim kayıtları alınamadı."); }
    finally { setBusy(false); }
  },[page,action,entityType,from,to]);

  useEffect(()=>{ void load(); },[load]);

  return <main className="detail-shell">
    <div className="detail-top"><Link href="/">← Genel bakış</Link><span className="eyebrow">VAMOLA / DENETİM</span></div>
    <header className="detail-header"><h1>Merkezi işlem geçmişi</h1><p>Doküman ve organizasyon kayıtlarında gerçekleşen işlemler.</p></header>
    {error && <div className="alert">{error}</div>}
    <section className="panel detail-panel">
      <div className="panel-head"><div><h3>Filtreler</h3><p>İşlem türü, kayıt türü ve tarih aralığı</p></div><button className="subtle" onClick={()=>{setAction("");setEntityType("");setFrom("");setTo("");setPage(1);}}>Filtreleri temizle</button></div>
      <div className="audit-filters">
        <label>İşlem türü<select value={action} onChange={e=>{setAction(e.target.value);setPage(1);}}><option value="">Tüm işlemler</option>{Object.entries(actionLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label>Kayıt türü<select value={entityType} onChange={e=>{setEntityType(e.target.value);setPage(1);}}><option value="">Tümü</option><option value="Document">Doküman</option><option value="OrgUnit">Organizasyon birimi</option></select></label>
        <label>Başlangıç<input type="date" value={from} onChange={e=>{setFrom(e.target.value);setPage(1);}}/></label>
        <label>Bitiş<input type="date" value={to} onChange={e=>{setTo(e.target.value);setPage(1);}}/></label>
      </div>
    </section>
    <section className="panel detail-panel">
      <div className="panel-head"><div><h3>İşlem kayıtları</h3><p>{result ? result.pagination.total+" kayıt" : "Kayıtlar yükleniyor"}</p></div><button className="subtle" disabled={busy} onClick={()=>void load()}>↻ Yenile</button></div>
      <div className="table-wrap"><table><thead><tr><th>TARİH</th><th>İŞLEM</th><th>KAYIT</th><th>İŞLEMİ YAPAN</th><th>AYRINTI</th></tr></thead><tbody>
        {busy && !result ? <tr><td colSpan={5} className="empty">Yükleniyor…</td></tr> : !result?.data.length ? <tr><td colSpan={5} className="empty">Bu filtrelerle eşleşen işlem bulunamadı.</td></tr> : result.data.map(event=><tr key={event.id}>
          <td>{new Date(event.createdAt).toLocaleString("tr-TR")}</td>
          <td>{actionLabels[event.action] || event.action}</td>
          <td>{event.document ? <><Link className="doc-link" href={"/documents/"+event.document.id}>{event.document.title}</Link><small>{event.document.recordNumber}{event.document.legacyId ? " · "+event.document.legacyId : ""}</small></> : <><b>{event.entityType}</b><small>{event.entityId}</small></>}</td>
          <td>{event.actorId || "Sistem / tanımlanmamış"}</td>
          <td className="audit-detail">{event.details ? JSON.stringify(event.details) : "—"}</td>
        </tr>)}
      </tbody></table></div>
      {result && <div className="audit-pagination"><span>Sayfa {result.pagination.page} / {Math.max(1,result.pagination.totalPages)}</span><div><button className="subtle" disabled={busy || page<=1} onClick={()=>setPage(p=>p-1)}>Önceki</button><button className="subtle" disabled={busy || page>=result.pagination.totalPages} onClick={()=>setPage(p=>p+1)}>Sonraki</button></div></div>}
    </section>
    <p className="form-hint">Bu ekran mevcut denetim olaylarını listeler. Kullanıcı kimliği, oturum ve rol tabanlı erişim altyapısı henüz devreye alınmadığından işlem yapan kişi alanı her kayıtta dolu olmayabilir.</p>
  </main>;
}
