"use client";

import { useEffect, useMemo, useState } from "react";

type Unit = { id: string; code: string; name: string; parentId?: string | null; isActive?: boolean };
type DocumentRow = {
  id: string; recordNumber: string; legacyId: string | null; title: string; documentType: string;
  documentCode: string | null; legacyDocumentCode: string | null; decimalFolderCode: string | null;
  status: string; updatedAt: string; ownerUnit: Unit | null;
};
const statusLabels: Record<string, string> = {
  PLANNED: "Planlandı", DRAFT: "Taslak", IN_REVIEW: "İncelemede", APPROVED: "Onaylandı",
  PUBLISHED: "Yürürlükte", SUPERSEDED: "Revize edildi", ARCHIVED: "Arşiv", WITHDRAWN: "Yürürlükten kaldırıldı"
};

export default function Home() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [allUnits, setAllUnits] = useState<Unit[]>([]);
  const [canManageUnits, setCanManageUnits] = useState(false);
  const [currentSystemRole, setCurrentSystemRole] = useState("USER");
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [unitEditForm, setUnitEditForm] = useState({code:"",name:"",parentId:""});
  const [unitHistory, setUnitHistory] = useState<Array<{id:string;action:string;oldName:string|null;newName:string|null;oldCode:string|null;newCode:string|null;note:string|null;changedAt:string}>>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showUnitForm, setShowUnitForm] = useState(false);
  const [showImport,setShowImport] = useState(false);
  const [importRecords,setImportRecords] = useState<Array<Record<string,string>>>([]);
  const [importPreview,setImportPreview] = useState<any>(null);
  const [importBusy,setImportBusy] = useState(false);
  const [applyExactUnitMatches,setApplyExactUnitMatches] = useState(false);
  const [unitForm, setUnitForm] = useState({ code: "", name: "", parentId: "" });
  const [saving, setSaving] = useState(false);
  const [busyDocument, setBusyDocument] = useState("");
  const [form, setForm] = useState({ title: "", documentType: "Politika", documentCode: "", decimalFolderCode: "", ownerUnitId: "" });

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const [docsRes, unitsRes, allUnitsRes, sessionRes] = await Promise.all([fetch("/api/documents"), fetch("/api/units"), fetch("/api/units?includeInactive=true"), fetch("/api/auth/session")]);
      const docs = await docsRes.json();
      const org = await unitsRes.json();
      const allOrg = await allUnitsRes.json();
      const session = await sessionRes.json();
      if (!docsRes.ok) throw new Error(docs.error || "Dokümanlar yüklenemedi.");
      if (!unitsRes.ok) throw new Error(org.error || "Birimler yüklenemedi.");
      if (!allUnitsRes.ok) throw new Error(allOrg.error || "Organizasyon kayıtları yüklenemedi.");
      setDocuments(docs.data);
      setUnits(org.data);
      setAllUnits(allOrg.data);
      setCurrentSystemRole(sessionRes.ok && typeof session.data?.systemRole === "string" ? session.data.systemRole : "USER");
      setCanManageUnits(sessionRes.ok && session.data?.systemRole === "GOVERNANCE_ADMIN");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sunucuya ulaşılamadı.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => documents.filter(d =>
    [d.title, d.recordNumber, d.legacyId || "", d.documentCode || "", d.legacyDocumentCode || "", d.ownerUnit?.name || ""].join(" ").toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr"))
  ), [documents, query]);

  const counts = useMemo(() => ({
    total: documents.length,
    planned: documents.filter(d => d.status === "PLANNED").length,
    review: documents.filter(d => d.status === "IN_REVIEW").length,
    published: documents.filter(d => d.status === "PUBLISHED").length
  }), [documents]);

  async function deactivateUnit(unit: Unit) {
    if (!window.confirm(`“${unit.name}” birimini pasifleştirmek istiyor musunuz? Geçmiş kayıtları korunur.`)) return;
    setError("");
    try {
      const response = await fetch(`/api/units/${unit.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive: false, note: "Birim yönetim ekranından pasifleştirildi." }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Birim güncellenemedi."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Birim güncellenemedi."); }
  }

  async function loadUnitHistory(id:string) {
    try {
      const response=await fetch("/api/units/"+id);
      const result=await response.json(); if(!response.ok) throw new Error(result.error || "Birim geçmişi alınamadı.");
      setUnitHistory(result.data.history || []);
    } catch(e) { setError(e instanceof Error ? e.message : "Birim geçmişi alınamadı."); }
  }

  async function previewImport(records:Array<Record<string,string>>) {
    setImportBusy(true); setError("");
    try {
      const response=await fetch("/api/documents/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({records,mode:"preview"})});
      const result=await response.json(); if(!response.ok) throw new Error(result.error || "Aktarım ön izlemesi oluşturulamadı.");
      setImportRecords(records); setImportPreview(result.data);
    } catch(e) { setError(e instanceof Error ? e.message : "Aktarım ön izlemesi oluşturulamadı."); }
    finally { setImportBusy(false); }
  }

  async function commitImport() {
    setImportBusy(true); setError("");
    try {
      const response=await fetch("/api/documents/import",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({records:applyExactUnitMatches ? importRecords.map(row=>{const match=importPreview?.ownerUnitMappings?.find((m:any)=>m.legacyId===row.legacyId)?.exactUnitMatch;return match?{...row,ownerUnitId:match.id}:row;}) : importRecords,mode:"commit",confirm:true})});
      const result=await response.json(); if(!response.ok) throw new Error(result.error || "Envanter aktarılamadı.");
      setImportPreview(result.data); await refresh();
      setShowImport(false); setImportRecords([]); setImportPreview(null);
    } catch(e) { setError(e instanceof Error ? e.message : "Envanter aktarılamadı."); }
    finally { setImportBusy(false); }
  }

  async function readImportFile(file:File) {
    setError("");
    try {
      const raw=await file.text();
      const rows=parseDelimited(raw);
      if(rows.length<2) throw new Error("CSV dosyasında başlık ve en az bir kayıt satırı bulunmalıdır.");
      const headers=rows[0].map(h=>h.trim());
      const required=["Kayıt No","Doküman Adı","Doküman Türü","Durum"];
      const missing=required.filter(h=>!headers.includes(h));
      if(missing.length) throw new Error("Eksik sütunlar: "+missing.join(", "));
      const records=rows.slice(1).filter(row=>row.some(cell=>cell.trim())).map(row=>{
        const data:Record<string,string>={};
        headers.forEach((header,index)=>data[header]=row[index] || "");
        const date=data["Tarih"] || "";
        const dateMatch=date.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
        return {
          ...data,
          legacyId:data["Kayıt No"],
          documentCode:data["Doküman Kodu"],
          title:data["Doküman Adı"],
          decimalFolderCode:data["Desimal Klasör Kodu"],
          subfolderName:data["Alt Klasör Adı"],
          documentType:data["Doküman Türü"],
          ownerLabel:data["Doküman Sahibi"],
          responsibleUnitLabel:data["Hazırlayan / Sorumlu Birim"],
          status:data["Durum"],
          priority:data["Öncelik"],
          version:data["Sürüm"],
          date:dateMatch ? dateMatch[3]+"-"+dateMatch[2].padStart(2,"0")+"-"+dateMatch[1].padStart(2,"0") : date,
          confidentiality:data["Gizlilik"],
          relatedDocuments:data["İlişkili Doküman / Süreç"],
          note:data["Not"]
        };
      });
      await previewImport(records);
    } catch(e) { setError(e instanceof Error ? e.message : "CSV dosyası okunamadı."); }
  }

  async function updateUnit(id:string, changes:Record<string,unknown>) {
    setError("");
    try {
      const response=await fetch("/api/units/"+id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(changes)});
      const result=await response.json(); if(!response.ok) throw new Error(result.error || "Birim güncellenemedi.");
      setEditingUnit(null); await refresh();
    } catch(e) { setError(e instanceof Error ? e.message : "Birim güncellenemedi."); }
  }

  async function saveUnitEdit(event:React.FormEvent) {
    event.preventDefault();
    if(!editingUnit) return;
    await updateUnit(editingUnit.id,unitEditForm);
  }

  async function createUnit(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const response = await fetch("/api/units", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(unitForm) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Birim oluşturulamadı.");
      setShowUnitForm(false); setUnitForm({ code: "", name: "", parentId: "" }); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Birim oluşturulamadı."); }
    finally { setSaving(false); }
  }

  async function transitionDocument(document: DocumentRow) {
    const next: Record<string, string> = { PLANNED: "DRAFT", DRAFT: "IN_REVIEW", IN_REVIEW: "APPROVED", APPROVED: "PUBLISHED" };
    const target = next[document.status];
    if (!target) return;
    setBusyDocument(document.id);
    setError("");
    try {
      const response = await fetch(`/api/documents/${document.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "TRANSITION", status: target }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Durum güncellenemedi.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Durum güncellenemedi."); }
    finally { setBusyDocument(""); }
  }

  async function createDocument(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/documents", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Kayıt oluşturulamadı.");
      setShowForm(false);
      setForm({ title: "", documentType: "Politika", documentCode: "", decimalFolderCode: "", ownerUnitId: "" });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kayıt oluşturulamadı.");
    } finally { setSaving(false); }
  }

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">V</span><div><b>VAMOLA</b><small>YÖNETİM SİSTEMLERİ</small></div></div>
        <div className="nav-label">ÇALIŞMA ALANI</div>
        <a className="nav-item active" href="#"><span>▦</span> Genel Bakış</a>
        <a className="nav-item" href="#documents"><span>▤</span> Dokümanlar</a>
        {["ADMIN","GOVERNANCE_ADMIN"].includes(currentSystemRole) && <a className="nav-item" href="/audit"><span>◷</span> İşlem geçmişi</a>}
        {currentSystemRole === "ADMIN" && <a className="nav-item" href="/users"><span>♙</span> Kullanıcılar</a>}
        <a className="nav-item" href="/account"><span>⚿</span> Hesap güvenliği</a>
        {currentSystemRole === "GOVERNANCE_ADMIN" && <a className="nav-item" href="/access-control"><span>◈</span> Gizlilik erişimleri</a>}
        <a className="nav-item" href="#units"><span>⌂</span> Organizasyon</a>
        <div className="sidebar-bottom"><div className="system-dot" /> Sistem çekirdeği <span>v0.1</span></div>
      </aside>

      <section className="main">
        <header className="topbar"><div><span className="eyebrow">VAMOLA / DOKÜMAN VE KAYIT YÖNETİMİ</span><h1>Genel Bakış</h1></div><div className="top-actions"><span className="environment">GELİŞTİRME ORTAMI</span>{currentSystemRole === "GOVERNANCE_ADMIN" && <button className="subtle" onClick={()=>{setShowImport(true);setImportPreview(null);setImportRecords([]);setApplyExactUnitMatches(false);}}>Envanter aktar</button>}<button className="subtle" onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"});window.location.href="/login";}}>Oturumu kapat</button><button className="primary" onClick={() => setShowForm(true)}>＋ Yeni doküman</button></div></header>
        {error && <div className="alert">{error}</div>}
        <div className="intro"><div><h2>Kurumsal bilgi, tek merkezde.</h2><p>Dokümanların kaydı, sınıflandırılması ve yaşam döngüsü için merkezi çalışma alanı.</p></div><span className="intro-symbol">V.</span></div>

        <div className="metrics">
          <Metric label="Toplam kayıt" value={loading ? "—" : counts.total.toString()} note="Sistemdeki dokümanlar" />
          <Metric label="Planlandı" value={loading ? "—" : counts.planned.toString()} note="Henüz hazırlanmamış kayıtlar" />
          <Metric label="İncelemede" value={loading ? "—" : counts.review.toString()} note="Değerlendirme bekliyor" />
          <Metric label="Yürürlükte" value={loading ? "—" : counts.published.toString()} note="Güncel dokümanlar" />
        </div>

        <section className="panel" id="documents">
          <div className="panel-head"><div><h3>Doküman kayıtları</h3><p>Kurumsal doküman sicili</p></div><button className="subtle" onClick={() => void refresh()}>↻ Yenile</button></div>
          <div className="toolbar"><div className="search"><span>⌕</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Ad, kayıt no, kod veya birim ara..." /></div><span className="result-count">{filtered.length} kayıt</span></div>
          <div className="table-wrap"><table><thead><tr><th>KAYIT NO / DOKÜMAN</th><th>TÜR</th><th>SORUMLU BİRİM</th><th>DESİMAL KOD</th><th>DURUM</th><th>İŞLEM</th></tr></thead><tbody>
            {loading ? <tr><td colSpan={6} className="empty">Kayıtlar yükleniyor…</td></tr> : filtered.length === 0 ? <tr><td colSpan={5} className="empty">Henüz doküman kaydı yok. İlk kaydı oluşturabilirsiniz.</td></tr> : filtered.map(d => <tr key={d.id}><td><b><a className="doc-link" href={"/documents/"+d.id}>{d.title}</a></b><small>{d.recordNumber}{d.legacyId ? " · "+d.legacyId : ""}{d.documentCode ? " · " + d.documentCode : ""}</small></td><td>{d.documentType}</td><td>{d.ownerUnit?.name || "Atanmamış"}</td><td>{d.decimalFolderCode || "—"}</td><td><span className={"status " + d.status.toLowerCase()}>{statusLabels[d.status] || d.status}</span></td><td>{["PLANNED","DRAFT","IN_REVIEW","APPROVED"].includes(d.status) ? <button className="row-action" disabled={busyDocument === d.id} onClick={() => void transitionDocument(d)}>{busyDocument === d.id ? "…" : d.status === "PLANNED" ? "Hazırlığa başla" : d.status === "DRAFT" ? "İncelemeye gönder" : d.status === "IN_REVIEW" ? "Onayla" : "Yayımla"}</button> : <span className="muted-cell">—</span>}</td></tr>)}
          </tbody></table></div>
        </section>

        <section className="panel units-panel" id="units">
          <div className="panel-head"><div><h3>Organizasyon birimleri</h3><p>Doküman sorumluluğu birim esaslıdır</p></div><div className="unit-actions"><span className="unit-total">{units.length} aktif birim</span>{canManageUnits && <button className="subtle" onClick={() => setShowUnitForm(true)}>＋ Birim ekle</button>}</div></div>
          {allUnits.length ? <div className="org-unit-table">{allUnits.map(u => <div className={"org-unit-row "+(!u.isActive?"inactive-unit":"")} key={u.id}><div className="org-unit-name"><b>{u.code}</b><span>{u.name}</span><small>{u.parentId ? "Üst birim: "+(allUnits.find(p=>p.id===u.parentId)?.name || "Birim") : "Üst birim yok"}</small></div><span className={"unit-state "+(u.isActive?"active":"inactive")}>{u.isActive?"Aktif":"Pasif"}</span>{canManageUnits && <div className="org-unit-actions"><button className="row-action" onClick={()=>{setEditingUnit(u);setUnitEditForm({code:u.code,name:u.name,parentId:u.parentId || ""});setUnitHistory([]);void loadUnitHistory(u.id);}}>Düzenle</button>{u.isActive ? <button className="row-action reject-action" onClick={()=>void deactivateUnit(u)}>Pasifleştir</button> : <button className="row-action" onClick={()=>void updateUnit(u.id,{isActive:true})}>Yeniden etkinleştir</button>}</div>}</div>)}</div> : <p className="muted-note">Birim yapısı henüz veritabanına aktarılmadı.</p>}
        </section>
        <footer>VAMOLA · Doküman ve Kayıt Yönetim Sistemi <span>İlk geliştirme sürümü</span></footer>
      </section>

      {showImport && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget){setShowImport(false);setImportPreview(null);}}}><div className="modal import-modal"><div className="modal-head"><div><span className="eyebrow">ENVANTER TAŞIMA</span><h2>Mevcut doküman envanterini aktar</h2></div><button type="button" className="close" onClick={()=>{setShowImport(false);setImportPreview(null);}}>×</button></div>
        <p className="form-hint">Çalışma kitabını Excel'de CSV UTF-8 biçiminde dışa aktarın. Sistem önce ön izleme ve doğrulama yapar; siz onaylamadan hiçbir kayıt oluşturulmaz.</p>
        <label>Envanter CSV dosyası<input type="file" accept=".csv,text/csv" onChange={e=>{const file=e.target.files?.[0];if(file)void readImportFile(file);}}/></label>
        {importBusy && <p className="muted-note">Dosya inceleniyor…</p>}
        {importPreview && <div className="import-preview"><div className="import-metrics"><div><b>{importPreview.total}</b><small>Toplam satır</small></div><div><b>{importPreview.valid}</b><small>Aktarıma uygun</small></div><div><b>{importPreview.issues.length}</b><small>Hata</small></div><div><b>{importPreview.ownerUnitMappings.length}</b><small>Birim eşleştirmesi incelenecek</small></div></div><div className="import-status-summary"><b>Kaynak durum dağılımı</b>{Object.entries(importPreview.statusCounts).map(([status,count])=><span key={status}>{status==="PLANNED"?"Planlandı":status==="IN_REVIEW"?"İncelemede":status}: {String(count)}</span>)}<small>{importPreview.codeHandling.proposedCodesKeptAsLegacyOnly} kod önerisi resmî kod alanına alınmadan korunacak.</small></div>
          <p className="form-hint">Yalnızca ENV-001, ENV-002 ve ENV-003 kayıtlarının kodları resmî doküman kodu olarak aktarılır. Diğer kodlar eski envanter önerisi olarak korunur. Birim adları otomatik sorumlu birime dönüştürülmez; kaynak etiketleri saklanır.</p><label className="mapping-choice"><input type="checkbox" checked={applyExactUnitMatches} onChange={e=>setApplyExactUnitMatches(e.target.checked)}/> Tam adı eşleşen aktif birimleri sorumlu birim olarak ata (yalnızca açıkça onaylanan birebir eşleşmeler)</label>
          {importPreview.issues.length>0 && <div className="import-issues"><b>Aktarımı engelleyen kayıtlar</b>{importPreview.issues.map((issue:any,index:number)=><small key={index}>Satır {issue.row} · {issue.legacyId || "Kayıt no yok"}: {issue.issue}</small>)}</div>}
          {importPreview.ownerUnitMappings.length>0 && <div className="import-mapping"><b>Birim eşleştirmesi incelemesi</b>{importPreview.ownerUnitMappings.slice(0,8).map((m:any)=><small key={m.legacyId}>{m.legacyId}: {m.sourceLabel} {m.matchingUnitCount>1 ? "— aynı adlı birden fazla aktif birim var; eşleştirme belirsiz" : m.exactUnitMatch ? "— tek ve birebir eşleşme bulundu" : "— eşleşen aktif birim yok"}</small>)}</div>}
          <div className="modal-actions"><button type="button" className="subtle" onClick={()=>{setImportPreview(null);setImportRecords([]);}}>Ön izlemeyi temizle</button><button className="primary" disabled={importBusy || importPreview.valid!==importPreview.total || importPreview.total===0} onClick={()=>void commitImport()}>Doğrulanan {importPreview.total} kaydı aktar</button></div>
        </div>}
      </div></div>}
      {editingUnit && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setEditingUnit(null);}}><form className="modal" onSubmit={saveUnitEdit}><div className="modal-head"><div><span className="eyebrow">ORGANİZASYON</span><h2>Birim bilgilerini düzenle</h2></div><button type="button" className="close" onClick={()=>setEditingUnit(null)}>×</button></div><label>Birim kodu<input required value={unitEditForm.code} onChange={e=>setUnitEditForm({...unitEditForm,code:e.target.value})}/></label><label>Birim adı<input required value={unitEditForm.name} onChange={e=>setUnitEditForm({...unitEditForm,name:e.target.value})}/></label><label>Üst birim<select value={unitEditForm.parentId} onChange={e=>setUnitEditForm({...unitEditForm,parentId:e.target.value})}><option value="">Üst birim yok</option>{allUnits.filter(u=>u.id!==editingUnit.id && u.isActive).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label><p className="form-hint">Birim değişiklikleri geçmişe kaydedilir. Mevcut doküman kayıtlarının tarihsel ilişkileri korunur.</p><div className="unit-history"><b>Değişiklik geçmişi</b>{unitHistory.length ? unitHistory.map(h=><div className="unit-history-item" key={h.id}><span>{h.action==="CREATED"?"Oluşturuldu":h.action==="DEACTIVATED"?"Pasifleştirildi":h.action==="REACTIVATED"?"Yeniden etkinleştirildi":"Güncellendi"}</span><small>{new Date(h.changedAt).toLocaleString("tr-TR")} · {h.oldName && h.newName && h.oldName!==h.newName ? h.oldName+" → "+h.newName : h.newCode && h.newCode!==h.oldCode ? h.oldCode+" → "+h.newCode : h.note || "Birim kaydı güncellendi"}</small></div>) : <small>Geçmiş kaydı yükleniyor veya henüz bulunmuyor.</small>}</div><div className="modal-actions"><button type="button" className="subtle" onClick={()=>setEditingUnit(null)}>Vazgeç</button><button className="primary">Değişiklikleri kaydet</button></div></form></div>}
      {showUnitForm && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowUnitForm(false); }}><form className="modal" onSubmit={createUnit}><div className="modal-head"><div><span className="eyebrow">ORGANİZASYON</span><h2>Birim oluştur</h2></div><button type="button" className="close" onClick={() => setShowUnitForm(false)}>×</button></div><label>Birim kodu<input required value={unitForm.code} onChange={e => setUnitForm({ ...unitForm, code: e.target.value })} placeholder="Örn. VAM-GM" /></label><label>Birim adı<input required value={unitForm.name} onChange={e => setUnitForm({ ...unitForm, name: e.target.value })} placeholder="Kurumsal birim adı" /></label><label>Üst birim<select value={unitForm.parentId} onChange={e => setUnitForm({ ...unitForm, parentId: e.target.value })}><option value="">Üst birim yok</option>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label><p className="form-hint">Birim kodu benzersiz olmalıdır. Organizasyon değişiklikleri birim kaydını silmeden pasifleştirme yoluyla yönetilir.</p><div className="modal-actions"><button type="button" className="subtle" onClick={() => setShowUnitForm(false)}>Vazgeç</button><button className="primary" disabled={saving}>{saving ? "Kaydediliyor…" : "Birimi oluştur"}</button></div></form></div>}
      {showForm && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowForm(false); }}><form className="modal" onSubmit={createDocument}><div className="modal-head"><div><span className="eyebrow">YENİ KAYIT</span><h2>Doküman oluştur</h2></div><button type="button" className="close" onClick={() => setShowForm(false)}>×</button></div>
        <label>Doküman adı<input required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Dokümanın tam adı" /></label>
        <div className="form-grid"><label>Doküman türü<select value={form.documentType} onChange={e => setForm({ ...form, documentType: e.target.value })}><option>Politika</option><option>Prosedür</option><option>Talimat</option><option>Standart</option><option>Plan</option><option>Rapor</option><option>Form</option><option>Teknik doküman</option><option>Akademik doküman</option><option>Eğitim dokümanı</option><option>Diğer</option></select></label>
        <label>Sorumlu birim<select value={form.ownerUnitId} onChange={e => setForm({ ...form, ownerUnitId: e.target.value })}><option value="">Birim seçilmedi</option>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label></div>
        <div className="form-grid"><label>Mevcut doküman kodu<input value={form.documentCode} onChange={e => setForm({ ...form, documentCode: e.target.value })} placeholder="Varsa mevcut kod" /></label><label>Desimal klasör kodu<input value={form.decimalFolderCode} onChange={e => setForm({ ...form, decimalFolderCode: e.target.value })} placeholder="Örn. 1.2.3" /></label></div>
        <p className="form-hint">Sistem kayıt numarası otomatik üretilir. Mevcut doküman kodu kendiliğinden atanmaz.</p>
        <div className="modal-actions"><button type="button" className="subtle" onClick={() => setShowForm(false)}>Vazgeç</button><button className="primary" disabled={saving}>{saving ? "Kaydediliyor…" : "Kaydı oluştur"}</button></div>
      </form></div>}
    </main>
  );
}

function parseDelimited(input:string):string[][] {
  input=input.replace(/^\uFEFF/,"");
  const firstLine=input.split(/\r?\n/,1)[0] || "";
  const delimiter=(firstLine.match(/;/g)||[]).length>(firstLine.match(/,/g)||[]).length?";":",";
  const rows:string[][]=[]; let row:string[]=[]; let field=""; let quoted=false;
  for(let i=0;i<input.length;i++){
    const char=input[i];
    if(char==='"' && quoted && input[i+1]==='"'){field+='"';i++;}
    else if(char==='"'){quoted=!quoted;}
    else if(char===delimiter && !quoted){row.push(field);field="";}
    else if((char==="\n" || char==="\r") && !quoted){if(char==="\r" && input[i+1]==="\n")i++;row.push(field);rows.push(row);row=[];field="";}
    else field+=char;
  }
  if(field.length || row.length){row.push(field);rows.push(row);}
  return rows;
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>;
}
