"use client";

import { useEffect,useState } from "react";

export default function AcceptInvitationPage(){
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
      const r=await fetch("/api/auth/invitations/accept",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,password})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"Hesap oluşturulamadı.");
      setMessage("Hesabınız oluşturuldu. Şimdi oturum açabilirsiniz.");setToken("");setPassword("");setConfirm("");
    }catch(e){setError(e instanceof Error?e.message:"Hesap oluşturulamadı.");}
    finally{setBusy(false);}
  }
  return <main className="login-page"><form className="login-card" onSubmit={submit}>
    <div className="brand-mark">V</div><p className="eyebrow">KULLANICI DAVETİ</p><h1>Hesabınızı oluşturun</h1>
    <p className="login-copy">Davet bağlantısı 48 saat geçerlidir. Parolanız en az 12 karakter olmalıdır.</p>
    {error&&<div className="alert">{error}</div>}{message&&<div className="success-banner">{message}</div>}
    {!message&&<><label>Parola<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <label>Parola (tekrar)<input type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
    <button className="primary" disabled={busy||!token}>{busy?"Hesap oluşturuluyor…":"Hesabı oluştur"}</button></>}
    <p className="login-copy"><a href="/login">Oturum açmaya dön</a></p>
  </form></main>;
}
