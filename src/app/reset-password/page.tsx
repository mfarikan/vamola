"use client";

import { useEffect, useState } from "react";

export default function ResetPasswordPage() {
  const [token,setToken]=useState("");
  const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{setToken(new URLSearchParams(window.location.search).get("token")||"");},[]);
  async function submit(e:React.FormEvent){
    e.preventDefault();setError("");setMessage("");
    if(password!==confirm){setError("Parola tekrarı eşleşmiyor.");return;}
    setBusy(true);
    try{
      const r=await fetch("/api/auth/password-reset/confirm",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,password})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"Parola yenilenemedi.");
      setMessage("Parolanız yenilendi. Güvenlik nedeniyle diğer oturumlar kapatıldı.");
      setToken("");setPassword("");setConfirm("");
    }catch(e){setError(e instanceof Error?e.message:"Parola yenilenemedi.");}
    finally{setBusy(false);}
  }
  return <main className="login-page"><form className="login-card" onSubmit={submit}>
    <div className="brand-mark">V</div><p className="eyebrow">HESAP GÜVENLİĞİ</p><h1>Yeni parola belirleyin</h1>
    <p className="login-copy">En az 12 karakter kullanın. Bağlantı tek kullanımlıktır ve 30 dakika geçerlidir.</p>
    {error&&<div className="alert">{error}</div>}{message&&<div className="success-banner">{message}</div>}
    {!message&&<><label>Yeni parola<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <label>Yeni parola (tekrar)<input type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
    <button className="primary" disabled={busy||!token}>{busy?"Kaydediliyor…":"Parolayı yenile"}</button></>}
    <p className="login-copy"><a href="/login">Oturum açmaya dön</a></p>
  </form></main>;
}
