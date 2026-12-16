"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, ...(mfaRequired ? (/^[0-9]{6}$/.test(mfaCode) ? { totpCode: mfaCode } : { backupCode: mfaCode }) : {}) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Oturum açılamadı.");
      if (result.data?.mfaRequired) { setMfaRequired(true); return; }
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Oturum açılamadı.");
    } finally { setBusy(false); }
  }

  return <main className="login-page"><form className="login-card" onSubmit={submit}>
    <div className="brand-mark">V</div><p className="eyebrow">VAMOLA · KURUMSAL SİSTEM</p>
    <h1>Oturum açın</h1><p className="login-copy">Doküman ve Kayıt Yönetim Sistemi</p>
    {error && <div className="alert">{error}</div>}
    <label>E-posta<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
    <label>Parola<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
    {mfaRequired && <label>Authenticator veya kurtarma kodu<input required autoComplete="one-time-code" value={mfaCode} onChange={e => setMfaCode(e.target.value)} placeholder="6 haneli kod veya kurtarma kodu" /></label>}
    {mfaRequired && <p className="login-copy">Authenticator kodu yerine tek kullanımlık kurtarma kodlarından birini de kullanabilirsiniz.</p>}
    <p className="login-copy"><a href="/forgot-password">Parolamı unuttum</a></p>
    <button className="primary" type="submit" disabled={busy}>{busy ? "Kontrol ediliyor…" : "Oturum aç"}</button>
  </form></main>;
}
