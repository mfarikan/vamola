"use client";

import { useState } from "react";

export default function ForgotPasswordPage() {
  const [email,setEmail]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent){
    e.preventDefault();setBusy(true);setError("");setMessage("");
    try{
      const r=await fetch("/api/auth/password-reset/request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"İstek gönderilemedi.");
      setMessage("Hesap bu e-posta ile kayıtlı ve etkinse parola yenileme bağlantısı gönderildi.");
    }catch(e){setError(e instanceof Error?e.message:"İstek gönderilemedi.");}
    finally{setBusy(false);}
  }
  return <main className="login-page"><form className="login-card" onSubmit={submit}>
    <div className="brand-mark">V</div><p className="eyebrow">HESAP KURTARMA</p><h1>Parolanızı mı unuttunuz?</h1>
    <p className="login-copy">Kayıtlı e-posta adresinize tek kullanımlık bağlantı gönderilir.</p>
    {error&&<div className="alert">{error}</div>}{message&&<div className="success-banner">{message}</div>}
    <label>E-posta<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <button className="primary" disabled={busy}>{busy?"Gönderiliyor…":"Yenileme bağlantısı gönder"}</button>
    <p className="login-copy"><a href="/login">Oturum açmaya dön</a></p>
  </form></main>;
}
