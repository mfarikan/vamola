"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Unit = { id: string; code: string; name: string };
type Version = { id: string; versionLabel: string; fileName: string | null; fileUrl: string | null; checksum: string | null; changeNote: string | null; createdAt: string };
type Reference = { id: string; sourceTitle: string; issuer: string | null; sourceUrl: string | null; sourceVersion: string | null; note: string | null };
type Approval = { id: string; sequence: number; state: string; responsibleUnit: Unit | null; assignee: { displayName: string } | null; decisionNote: string | null };
type Audit = { id: string; action: string; actorId: string | null; details: unknown; createdAt: string };
type RetentionEvent = { id: string; category: string; triggerDate: string | null; reviewDate: string | null; disposition: string | null; decision: string | null; createdAt: string };
type Doc = { id: string; recordNumber: string; legacyId: string | null; legacyDocumentCode: string | null; legacyStatus: string | null; legacyOwnerLabel: string | null; legacyResponsibleUnitLabel: string | null; legacyVersionLabel: string | null; legacyDate: string | null; legacyConfidentiality: string | null; legacyRelatedDocuments: string | null; legacyNote: string | null; priority: string | null; title: string; documentType: string; documentCode: string | null; decimalFolderCode: string | null; subfolderName: string | null; description: string | null; status: string; currentVersion: string | null; confidentiality: string; ownerUnit: Unit | null; versions: Version[]; externalReferences: Reference[]; retentionEvents: RetentionEvent[] };
const labels: Record<string,string> = { PLANNED:"Planlandı", DRAFT:"Taslak", IN_REVIEW:"İncelemede", APPROVED:"Onaylandı", PUBLISHED:"Yürürlükte", SUPERSEDED:"Revize edildi", ARCHIVED:"Arşiv", WITHDRAWN:"Yürürlükten kaldırıldı" };
const next: Record<string,string[]> = { PLANNED:["DRAFT"], DRAFT:["IN_REVIEW"], IN_REVIEW:["DRAFT","APPROVED"], APPROVED:["IN_REVIEW","PUBLISHED"], PUBLISHED:["SUPERSEDED","ARCHIVED","WITHDRAWN"], SUPERSEDED:["ARCHIVED"] };

export default function DocumentDetail() {
  const params = useParams<{id:string}>();
  const [doc,setDoc] = useState<Doc|null>(null);
  const [units,setUnits] = useState<Unit[]>([]);
  const [approvals,setApprovals] = useState<Approval[]>([]);
  const [audit,setAudit] = useState<Audit[]>([]);
  const [decisionNotes,setDecisionNotes] = useState<Record<string,string>>({});
  const [showRetention,setShowRetention] = useState(false);
  const [editingMetadata,setEditingMetadata] = useState(false);
  const [metadataForm,setMetadataForm] = useState({title:"",documentType:"",documentCode:"",decimalFolderCode:"",subfolderName:"",description:"",confidentiality:"INTERNAL",ownerUnitId:""});
  const [retentionForm,setRetentionForm] = useState({category:"",triggerDate:"",reviewDate:"",disposition:"",decision:""});
  const [approvalForm,setApprovalForm] = useState({ responsibleUnitId: "", sequence: "1" });
  const [showApproval,setShowApproval] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [versionForm,setVersionForm] = useState({versionLabel:"",fileName:"",fileUrl:"",checksum:"",changeNote:""});
  const [refForm,setRefForm] = useState({sourceTitle:"",issuer:"",sourceUrl:"",sourceVersion:"",note:""});
  const [showVersion,setShowVersion] = useState(false);
  const [showRef,setShowRef] = useState(false);

  async function load() {
    try {
      const [d,u,a,h] = await Promise.all([fetch("/api/documents/"+params.id),fetch("/api/units"),fetch("/api/documents/"+params.id+"/approvals"),fetch("/api/documents/"+params.id+"/audit")]);
      const dj=await d.json(), uj=await u.json(), aj=await a.json(), hj=await h.json();
      if(!d.ok) throw new Error(dj.error || "Doküman yüklenemedi.");
      setDoc(dj.data); setUnits(uj.data || []); setApprovals(aj.data || []); setAudit(hj.data || []);
      setMetadataForm({title:dj.data.title,documentType:dj.data.documentType,documentCode:dj.data.documentCode || "",decimalFolderCode:dj.data.decimalFolderCode || "",subfolderName:dj.data.subfolderName || "",description:dj.data.description || "",confidentiality:dj.data.confidentiality || "INTERNAL",ownerUnitId:dj.data.ownerUnitId || ""});
    } catch(e) { setError(e instanceof Error ? e.message : "Kayıt yüklenemedi."); }
  }
  useEffect(()=>{void load();},[params.id]);

  async function send(url:string, body:unknown, method="POST") {
    setBusy(true); setError("");
    try {
      const r=await fetch(url,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const j=await r.json(); if(!r.ok) throw new Error(j.error || "İşlem tamamlanamadı.");
      await load(); return true;
    } catch(e) { setError(e instanceof Error ? e.message : "İşlem tamamlanamadı."); return false; }
    finally { setBusy(false); }
  }
  if(!doc) return <main className="detail-shell"><Link href="/">← Genel bakış</Link><p>{error || "Doküman yükleniyor…"}</p></main>;

  return <main className="detail-shell">
    <div className="detail-top"><Link href="/">← Doküman siciline dön</Link><span className={"status "+doc.status.toLowerCase()}>{labels[doc.status] || doc.status}</span></div>
    {error && <div className="alert">{error}</div>}
    <header className="detail-header"><span className="eyebrow">{doc.recordNumber}</span><h1>{doc.title}</h1><p>{doc.documentType} · {doc.ownerUnit?.name || "Sorumlu birim atanmamış"}</p></header>
    <section className="panel detail-panel"><div className="panel-head"><div><h3>Doküman bilgileri</h3><p>Kimlik, sınıflandırma ve sorumluluk</p></div><button className="subtle" onClick={()=>setEditingMetadata(!editingMetadata)}>{editingMetadata?"Düzenlemeyi kapat":"Bilgileri düzenle"}</button></div>
      {editingMetadata && <form className="inline-form" onSubmit={e=>{e.preventDefault();void send("/api/documents/"+doc.id,metadataForm,"PATCH").then(ok=>{if(ok)setEditingMetadata(false);});}}>
        <label>Doküman adı<input required value={metadataForm.title} onChange={e=>setMetadataForm({...metadataForm,title:e.target.value})}/></label>
        <div className="form-grid"><label>Doküman türü<input required value={metadataForm.documentType} onChange={e=>setMetadataForm({...metadataForm,documentType:e.target.value})}/></label><label>Sorumlu birim<select value={metadataForm.ownerUnitId} onChange={e=>setMetadataForm({...metadataForm,ownerUnitId:e.target.value})}><option value="">Atanmamış</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label></div>
        <div className="form-grid"><label>Mevcut doküman kodu<input value={metadataForm.documentCode} onChange={e=>setMetadataForm({...metadataForm,documentCode:e.target.value})}/></label><label>Desimal klasör kodu<input value={metadataForm.decimalFolderCode} onChange={e=>setMetadataForm({...metadataForm,decimalFolderCode:e.target.value})}/></label></div>
        <div className="form-grid"><label>Alt klasör adı<input value={metadataForm.subfolderName} onChange={e=>setMetadataForm({...metadataForm,subfolderName:e.target.value})}/></label><label>Gizlilik<select value={metadataForm.confidentiality} onChange={e=>setMetadataForm({...metadataForm,confidentiality:e.target.value})}><option value="PUBLIC">Açık</option><option value="INTERNAL">Kurum içi</option><option value="CONFIDENTIAL">Gizli</option><option value="RESTRICTED">Kısıtlı erişim</option></select></label></div>
        <label>Açıklama<textarea rows={3} value={metadataForm.description} onChange={e=>setMetadataForm({...metadataForm,description:e.target.value})}/></label>
        <button className="primary" disabled={busy}>Değişiklikleri kaydet</button>
      </form>}
      <div className="detail-grid"><Info label="Doküman kodu" value={doc.documentCode || "Atanmamış"} /><Info label="Desimal klasör" value={doc.decimalFolderCode || "—"} /><Info label="Alt klasör" value={doc.subfolderName || "—"} /><Info label="Güncel sürüm" value={doc.currentVersion || "Henüz eklenmedi"} /><Info label="Gizlilik" value={doc.confidentiality} /><Info label="Sorumlu birim" value={doc.ownerUnit?.name || "Atanmamış"} /></div>
      <p className="detail-description">{doc.description || "Açıklama eklenmemiş."}</p>
    </section>
    {doc.legacyId && <section className="panel detail-panel"><div className="panel-head"><div><h3>Eski envanter kaydı</h3><p>Kaynak çalışma kitabından korunan bilgiler · {doc.legacyId}</p></div><span className="status">Aktarım kaynağı</span></div>
      <div className="detail-grid">
        <Info label="Kaynak envanter kodu" value={doc.legacyDocumentCode || "Kod belirtilmemiş"} />
        <Info label="Resmî doküman kodu" value={doc.documentCode || "Henüz resmî kod atanmamış"} />
        <Info label="Kaynak durum" value={doc.legacyStatus || "—"} />
        <Info label="Öncelik" value={doc.priority || "—"} />
        <Info label="Kaynak sürüm" value={doc.legacyVersionLabel || "—"} />
        <Info label="Kaynak tarih" value={doc.legacyDate ? new Date(doc.legacyDate).toLocaleDateString("tr-TR") : "—"} />
        <Info label="Kaynak doküman sahibi" value={doc.legacyOwnerLabel || "—"} />
        <Info label="Kaynak sorumlu birim etiketi" value={doc.legacyResponsibleUnitLabel || "—"} />
        <Info label="Kaynak gizlilik" value={doc.legacyConfidentiality || "—"} />
      </div>
      {doc.legacyRelatedDocuments && <p className="detail-description">İlişkili kayıt / süreç: {doc.legacyRelatedDocuments}</p>}
      {doc.legacyNote && <p className="detail-description">Kaynak notu: {doc.legacyNote}</p>}
      <p className="form-hint">Kaynak envanter alanları değişmeden saklanır. Sorumlu birim eşlemesi ayrıca yapılır; öneri niteliğindeki kodlar resmî doküman kodu olarak kullanılmaz.</p>
    </section>}
    <section className="panel detail-panel"><div className="panel-head"><div><h3>Yaşam döngüsü</h3><p>İzin verilen durum geçişleri</p></div></div><div className="action-row">
      {(next[doc.status] || []).map(s=><button key={s} disabled={busy} className="primary" onClick={()=>void send("/api/documents/"+doc.id,{action:"TRANSITION",status:s},"PATCH")}>{s==="DRAFT"?"Hazırlığa başla":s==="IN_REVIEW"?"İncelemeye gönder":s==="APPROVED"?"Onayla":s==="PUBLISHED"?"Yayımla":s==="SUPERSEDED"?"Revize edildi olarak işaretle":s==="ARCHIVED"?"Arşivle":s==="WITHDRAWN"?"Yürürlükten kaldır":"Taslağa döndür"}</button>)}
      {!next[doc.status]?.length && <span className="muted-note">Bu durumdan başka bir duruma geçiş tanımlı değil.</span>}
    </div></section>
    <section className="panel detail-panel"><div className="panel-head"><div><h3>İnceleme ve onay görevleri</h3><p>Kişi işlemleri, kurumsal birim sorumluluğu altında izlenir</p></div><button className="subtle" onClick={()=>setShowApproval(!showApproval)}>＋ Görev ata</button></div>
      {showApproval && <form className="inline-form" onSubmit={e=>{e.preventDefault();void send("/api/documents/"+doc.id+"/approvals",{responsibleUnitId:approvalForm.responsibleUnitId,sequence:Number(approvalForm.sequence)}).then(ok=>{if(ok){setShowApproval(false);setApprovalForm({responsibleUnitId:"",sequence:"1"});}});}}><div className="form-grid"><label>Sorumlu birim<select required value={approvalForm.responsibleUnitId} onChange={e=>setApprovalForm({...approvalForm,responsibleUnitId:e.target.value})}><option value="">Birim seçin</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label><label>İş akışı sırası<input type="number" min="1" value={approvalForm.sequence} onChange={e=>setApprovalForm({...approvalForm,sequence:e.target.value})}/></label></div><button className="primary" disabled={busy || !approvalForm.responsibleUnitId}>Onay görevi oluştur</button></form>}
      {approvals.length ? <div className="record-list">{approvals.map(a=><div className="record-item approval-item" key={a.id}><b>Adım {a.sequence}</b><span>{a.responsibleUnit?.name || a.assignee?.displayName || "Atama bilgisi yok"}</span><small>{a.state==="PENDING"?"Bekliyor":a.state==="APPROVED"?"Onaylandı":a.state==="REJECTED"?"Reddedildi":"İptal"} · {a.decisionNote || "Not yok"}</small>{a.state==="PENDING" && <div className="approval-actions"><input aria-label="Karar notu" placeholder="Karar notu (isteğe bağlı)" value={decisionNotes[a.id] || ""} onChange={e=>setDecisionNotes({...decisionNotes,[a.id]:e.target.value})}/><button disabled={busy} className="row-action" onClick={()=>void send("/api/documents/"+doc.id+"/approvals/"+a.id,{state:"APPROVED",decisionNote:decisionNotes[a.id] || ""},"PATCH")}>Onayla</button><button disabled={busy} className="row-action reject-action" onClick={()=>void send("/api/documents/"+doc.id+"/approvals/"+a.id,{state:"REJECTED",decisionNote:decisionNotes[a.id] || ""},"PATCH")}>Reddet</button></div>}</div>)}</div> : <p className="muted-note">Henüz inceleme veya onay görevi tanımlanmadı.</p>}
    </section>
    <section className="panel detail-panel"><div className="panel-head"><div><h3>Sürümler</h3><p>Dosya ve değişiklik geçmişi</p></div><button className="primary" onClick={()=>setShowVersion(!showVersion)}>＋ Sürüm ekle</button></div>
      {showVersion && <form className="inline-form" onSubmit={e=>{e.preventDefault();void send("/api/documents/"+doc.id+"/versions",versionForm).then(ok=>{if(ok){setShowVersion(false);setVersionForm({versionLabel:"",fileName:"",fileUrl:"",checksum:"",changeNote:""});}});}}><div className="form-grid"><label>Sürüm etiketi<input required value={versionForm.versionLabel} onChange={e=>setVersionForm({...versionForm,versionLabel:e.target.value})} placeholder="Örn. 1.0" /></label><label>Dosya adı<input value={versionForm.fileName} onChange={e=>setVersionForm({...versionForm,fileName:e.target.value})} /></label></div><label>Dosya bağlantısı<input value={versionForm.fileUrl} onChange={e=>setVersionForm({...versionForm,fileUrl:e.target.value})} placeholder="Dosya depolama bağlantısı" /></label><label>Değişiklik notu<input value={versionForm.changeNote} onChange={e=>setVersionForm({...versionForm,changeNote:e.target.value})} /></label><button className="primary" disabled={busy}>Sürümü kaydet</button></form>}
      {doc.versions.length ? <div className="record-list">{doc.versions.map(v=><div className="record-item" key={v.id}><b>v{v.versionLabel}</b><span>{v.fileName || "Dosya adı belirtilmedi"}</span><small>{new Date(v.createdAt).toLocaleString("tr-TR")} · {v.changeNote || "Değişiklik notu yok"}</small>{v.fileUrl && <a href={v.fileUrl} target="_blank" rel="noreferrer">Dosyayı aç ↗</a>}</div>)}</div> : <p className="muted-note">Henüz sürüm kaydı yok.</p>}
    </section>
    <section className="panel detail-panel"><div className="panel-head"><div><h3>Dış kaynaklar</h3><p>İlişkili mevzuat, standart ve referans dokümanlar</p></div><button className="subtle" onClick={()=>setShowRef(!showRef)}>＋ Kaynak ekle</button></div>
      {showRef && <form className="inline-form" onSubmit={e=>{e.preventDefault();void send("/api/documents/"+doc.id+"/references",refForm).then(ok=>{if(ok){setShowRef(false);setRefForm({sourceTitle:"",issuer:"",sourceUrl:"",sourceVersion:"",note:""});}});}}><label>Kaynak başlığı<input required value={refForm.sourceTitle} onChange={e=>setRefForm({...refForm,sourceTitle:e.target.value})}/></label><div className="form-grid"><label>Yayımlayan kurum<input value={refForm.issuer} onChange={e=>setRefForm({...refForm,issuer:e.target.value})}/></label><label>Sürüm / tarih bilgisi<input value={refForm.sourceVersion} onChange={e=>setRefForm({...refForm,sourceVersion:e.target.value})}/></label></div><label>Kaynak URL<input value={refForm.sourceUrl} onChange={e=>setRefForm({...refForm,sourceUrl:e.target.value})}/></label><label>İlişki notu<input value={refForm.note} onChange={e=>setRefForm({...refForm,note:e.target.value})}/></label><button className="primary" disabled={busy}>Referansı kaydet</button></form>}
      {doc.externalReferences.length ? <div className="record-list">{doc.externalReferences.map(r=><div className="record-item" key={r.id}><b>{r.sourceTitle}</b><span>{r.issuer || "Yayımlayan belirtilmedi"} · {r.sourceVersion || "Sürüm belirtilmedi"}</span><small>{r.note || ""}</small>{r.sourceUrl && <a href={r.sourceUrl} target="_blank" rel="noreferrer">Kaynağı aç ↗</a>}</div>)}</div> : <p className="muted-note">Henüz dış kaynak eklenmedi.</p>}
    </section>
    <section className="panel detail-panel"><div className="panel-head"><div><h3>Kayıt saklama ve tasfiye takibi</h3><p>Saklama sınıfı, tetikleyici ve gözden geçirme bilgileri; süre veya mevzuat varsayımı yapılmaz</p></div><button className="subtle" onClick={()=>setShowRetention(!showRetention)}>＋ Saklama kaydı</button></div>
      {showRetention && <form className="inline-form" onSubmit={e=>{e.preventDefault();void send("/api/documents/"+doc.id+"/retention",retentionForm).then(ok=>{if(ok){setShowRetention(false);setRetentionForm({category:"",triggerDate:"",reviewDate:"",disposition:"",decision:""});}});}}>
        <label>Saklama kategorisi<input required value={retentionForm.category} onChange={e=>setRetentionForm({...retentionForm,category:e.target.value})} placeholder="Kurumsal olarak tanımlanmış kategori" /></label>
        <div className="form-grid"><label>Tetikleyici tarih<input type="date" value={retentionForm.triggerDate} onChange={e=>setRetentionForm({...retentionForm,triggerDate:e.target.value})}/></label><label>Gözden geçirme tarihi<input type="date" value={retentionForm.reviewDate} onChange={e=>setRetentionForm({...retentionForm,reviewDate:e.target.value})}/></label></div>
        <label>Tasfiye / işlem bilgisi<input value={retentionForm.disposition} onChange={e=>setRetentionForm({...retentionForm,disposition:e.target.value})} placeholder="Henüz karar verilmediyse boş bırakın"/></label>
        <label>Karar / açıklama<input value={retentionForm.decision} onChange={e=>setRetentionForm({...retentionForm,decision:e.target.value})}/></label>
        <button className="primary" disabled={busy}>Saklama kaydını oluştur</button>
      </form>}
      {doc.retentionEvents?.length ? <div className="record-list">{doc.retentionEvents.map(event=><div className="record-item" key={event.id}><b>{event.category}</b><span>{event.triggerDate ? "Tetikleyici: "+new Date(event.triggerDate).toLocaleDateString("tr-TR") : "Tetikleyici tarih belirtilmedi"}</span><small>{event.reviewDate ? "Gözden geçirme: "+new Date(event.reviewDate).toLocaleDateString("tr-TR") : "Gözden geçirme tarihi belirtilmedi"} · {event.disposition || "Tasfiye işlemi tanımlanmadı"} · {event.decision || "Karar notu yok"}</small></div>)}</div> : <p className="muted-note">Henüz saklama veya tasfiye kaydı oluşturulmadı.</p>}
    </section>
    <section className="panel detail-panel"><div className="panel-head"><div><h3>İşlem geçmişi</h3><p>Bu doküman üzerinde kaydedilen sistem olayları</p></div><span className="result-count">{audit.length} kayıt</span></div>
      {audit.length ? <div className="record-list">{audit.map(event=><div className="record-item audit-item" key={event.id}><b>{event.action.replaceAll("_"," ")}</b><span>{event.actorId ? "İşlemi yapan: "+event.actorId : "Sistem işlemi / kullanıcı kimliği kaydedilmemiş"}</span><small>{new Date(event.createdAt).toLocaleString("tr-TR")}</small></div>)}</div> : <p className="muted-note">Henüz işlem geçmişi bulunmuyor.</p>}
    </section>
  </main>;
}
function Info({label,value}:{label:string;value:string}) { return <div className="info-item"><small>{label}</small><b>{value}</b></div>; }
