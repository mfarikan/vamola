"use client";

import { useEffect, useState } from "react";

type Session = { id: string; createdAt: string; expiresAt: string; current: boolean };

export default function AccountPage() {
  const [sessions,setSessions]=useState<Session[]>([]);
  const [currentPassword,setCurrentPassword]=useState("");
  const [newPassword,setNewPassword]=useState("");
  const [confirmPassword,setConfirmPassword]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  async function load() {
    const r=await fetch("/api/account/sessions"); const j=await r.json();
    if(!r.ok) throw new Error(j.error || "Oturumlar yüklenemedi.");
    setSessions(j.data);
  }
  useEffect(()=>{void load().catch(e=>setError(e.message));},[]);

  async function changePassword(e:React.FormEvent) {
    e.preventDefault(); setError(""); setMessage("");
    if(newPassword!==confirmPassword){setError("Yeni parola tekrarı eşleşmiyor.");return;}
    setBusy(true);
    try{
      const r=await fetch("/api/account/password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentPassword,newPassword})});
      const j=await r.json(); if(!r.ok) throw new Error(j.error || "Parola değiştirilemedi.");
      setCurrentPassword("");setNewPassword("");setConfirmPassword("");
      setMessage("Parola değiştirildi. Diğer etkin oturumlar kapatıldı.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Parola değiştirilemedi.");}
    finally{setBusy(false);}
  }

  async function revoke(id:string) {
    setError("");setMessage("");
    try{
      const r=await fetch("/api/account/sessions",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:id})});
      const j=await r.json();if(!r.ok) throw new Error(j.error || "Oturum iptal edilemedi.");
      if(j.data.current){window.location.href="/login?reason=session-revoked";return;}
      await load();setMessage("Seçilen oturum iptal edildi.");
    }catch(e){setError(e instanceof Error?e.message:"Oturum iptal edilemedi.");}
  }

  return <main className="detail-shell">
    <div className="detail-top"><a href="/">← Doküman siciline dön</a><span className="eyebrow">HESAP GÜVENLİĞİ</span></div>
    <header className="detail-header"><h1>Hesap ve oturumlar</h1><p>Parolanızı değiştirin ve etkin oturumlarınızı yönetin.</p></header>
    {error&&<div className="alert">{error}</div>}{message&&<div className="success-banner">{message}</div>}
    <section className="panel detail-panel">
      <div className="panel-head"><div><h3>Parola değiştir</h3><p>En az 12 karakter; bcrypt sınırı nedeniyle en fazla 72 UTF-8 baytı.</p></div></div>
      <form className="account-password-form" onSubmit={changePassword}>
        <label>Mevcut parola<input required type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/></label>
        <label>Yeni parola<input required type="password" minLength={12} autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>
        <label>Yeni parola (tekrar)<input required type="password" minLength={12} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label>
        <button className="primary" disabled={busy}>{busy?"Kaydediliyor…":"Parolayı değiştir"}</button>
      </form>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h3>Etkin oturumlar</h3><p>Bu hesapla açık olan ve henüz süresi dolmamış oturumlar.</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>OLUŞTURULMA</th><th>SON GEÇERLİLİK</th><th>DURUM</th><th></th></tr></thead><tbody>
        {sessions.map(s=><tr key={s.id}><td>{new Date(s.createdAt).toLocaleString("tr-TR")}</td><td>{new Date(s.expiresAt).toLocaleString("tr-TR")}</td><td>{s.current?"Bu oturum":"Diğer oturum"}</td><td><button className="row-action" onClick={()=>void revoke(s.id)}>Oturumu iptal et</button></td></tr>)}
        {!sessions.length&&<tr><td colSpan={4}>Etkin oturum bulunamadı.</td></tr>}
      </tbody></table></div>
    </section>
  </main>;
}
