"use client";

import { useEffect,useState } from "react";
type Unit={id:string;code:string;name:string};
const systemRoles=["USER","ADMIN","GOVERNANCE_ADMIN","UNIT_MANAGER","EDITOR","REVIEWER","VIEWER"];
const unitRoles=["UNIT_MANAGER","DOCUMENT_OWNER","EDITOR","REVIEWER","VIEWER"];
export default function InviteUserPage(){
 const [units,setUnits]=useState<Unit[]>([]);
 const [email,setEmail]=useState("");
 const [displayName,setDisplayName]=useState("");
 const [systemRole,setSystemRole]=useState("USER");
 const [unitId,setUnitId]=useState("");
 const [unitRole,setUnitRole]=useState("EDITOR");
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 useEffect(()=>{void fetch("/api/units").then(r=>r.json()).then(j=>setUnits(j.data||[])).catch(()=>setError("Birim listesi alınamadı."));},[]);
 async function submit(e:React.FormEvent){
  e.preventDefault();setError("");setMessage("");setBusy(true);
  try{
   const memberships=unitId?[{unitId,role:unitRole}]:[];
   const r=await fetch("/api/invitations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,displayName,systemRole,memberships})});
   const j=await r.json();if(!r.ok)throw new Error(j.error||"Davet gönderilemedi.");
   setMessage("Davet e-postası gönderildi. Bağlantı 48 saat geçerlidir.");setEmail("");setDisplayName("");setUnitId("");setSystemRole("USER");
  }catch(e){setError(e instanceof Error?e.message:"Davet gönderilemedi.");}
  finally{setBusy(false);}
 }
 return <main className="detail-shell">
  <div className="detail-top"><a href="/users">← Kullanıcı yönetimine dön</a><span className="eyebrow">YENİ KULLANICI DAVETİ</span></div>
  <header className="detail-header"><h1>Kullanıcı davet et</h1><p>Hesap, davet bağlantısı üzerinden kullanıcı tarafından oluşturulur.</p></header>
  {error&&<div className="alert">{error}</div>}{message&&<div className="success-banner">{message}</div>}
  <section className="panel detail-panel"><form className="user-create-form invite-form" onSubmit={submit}>
   <label>Ad soyad<input required minLength={2} maxLength={120} value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>
   <label>Kurumsal e-posta<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
   <label>Sistem rolü<select value={systemRole} onChange={e=>setSystemRole(e.target.value)}>{systemRoles.map(r=><option key={r}>{r}</option>)}</select></label>
   <label>Birim<select value={unitId} onChange={e=>setUnitId(e.target.value)}><option value="">Birim seçilmedi</option>{units.map(u=><option key={u.id} value={u.id}>{u.code} · {u.name}</option>)}</select></label>
   <label>Birim rolü<select value={unitRole} onChange={e=>setUnitRole(e.target.value)}>{unitRoles.map(r=><option key={r}>{r}</option>)}</select></label>
   <button className="primary" disabled={busy}>{busy?"Gönderiliyor…":"Davet e-postası gönder"}</button>
  </form></section>
 </main>;
}
