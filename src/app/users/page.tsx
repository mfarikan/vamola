"use client";

import { useEffect, useState } from "react";

type Unit = { id: string; code: string; name: string; isActive: boolean };
type User = { id: string; email: string; displayName: string; systemRole: string; isActive: boolean; mfaEnabled: boolean; memberships: Array<{ id: string; unitId: string; role: string; unit: { code: string; name: string; isActive: boolean } }> };

const roles = ["USER", "ADMIN", "GOVERNANCE_ADMIN", "UNIT_MANAGER", "EDITOR", "REVIEWER", "VIEWER"];
const unitRoles = ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR", "REVIEWER", "VIEWER"];

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [systemRole, setSystemRole] = useState("USER");
  const [unitId, setUnitId] = useState("");
  const [unitRole, setUnitRole] = useState("EDITOR");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editRole, setEditRole] = useState("USER");
  const [editMemberships, setEditMemberships] = useState<Array<{unitId:string;role:string}>>([]);

  async function refresh() {
    const [u, org] = await Promise.all([fetch("/api/users"), fetch("/api/units?includeInactive=true")]);
    const uj = await u.json(); const oj = await org.json();
    if (!u.ok) throw new Error(uj.error || "Kullanıcı listesi alınamadı.");
    if (!org.ok) throw new Error(oj.error || "Birim listesi alınamadı.");
    setUsers(uj.data); setUnits(oj.data);
  }
  useEffect(() => { void refresh().catch(e => setError(e.message)); }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const memberships = unitId ? [{ unitId, role: unitRole }] : [];
      const response = await fetch("/api/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, displayName, password, systemRole, memberships }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Kullanıcı oluşturulamadı.");
      setEmail(""); setDisplayName(""); setPassword(""); setUnitId(""); setSystemRole("USER");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Kullanıcı oluşturulamadı."); }
    finally { setBusy(false); }
  }

  function startEdit(user: User) { setEditingUser(user); setEditRole(user.systemRole); setEditMemberships(user.memberships.map(m=>({unitId:m.unitId,role:m.role}))); }

  async function saveEdit(event: React.FormEvent) {
    event.preventDefault(); if (!editingUser) return; setBusy(true); setError("");
    try {
      const response = await fetch("/api/users/"+editingUser.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemRole:editRole,memberships:editMemberships})});
      const result=await response.json(); if(!response.ok) throw new Error(result.error||"Kullanıcı yetkileri güncellenemedi.");
      setEditingUser(null); await refresh();
    } catch(e) { setError(e instanceof Error?e.message:"Kullanıcı yetkileri güncellenemedi."); }
    finally { setBusy(false); }
  }

  async function toggle(user: User) {
    setError("");
    try {
      const response = await fetch("/api/users/"+user.id, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isActive: !user.isActive }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Hesap güncellenemedi.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Hesap güncellenemedi."); }
  }

  return <main className="detail-shell">
    <div className="detail-top"><a href="/">← Doküman siciline dön</a><span className="eyebrow">KULLANICI VE ERİŞİM YÖNETİMİ</span></div>
    <header className="detail-header"><h1>Kullanıcı hesapları</h1><p>Hesaplar, sistem rolleri ve kurumsal birim üyelikleri.</p></header>
    {error && <div className="alert">{error}</div>}
    <section className="panel detail-panel">
      <div className="panel-head"><div><h3>Yeni kullanıcı</h3><p>Parola en az 12 karakter olmalıdır.</p></div></div>
      <form className="user-create-form" onSubmit={create}>
        <label>Ad soyad<input required value={displayName} onChange={e=>setDisplayName(e.target.value)} /></label>
        <label>Kurumsal e-posta<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label>İlk parola<input required type="password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} /></label>
        <label>Sistem rolü<select value={systemRole} onChange={e=>setSystemRole(e.target.value)}>{roles.map(r=><option key={r} value={r}>{r}</option>)}</select></label>
        <label>Birim üyeliği (isteğe bağlı)<select value={unitId} onChange={e=>setUnitId(e.target.value)}><option value="">Birim seçilmedi</option>{units.map(u=><option key={u.id} value={u.id} disabled={!u.isActive}>{u.code} · {u.name}{u.isActive?"":" (pasif)"}</option>)}</select></label>
        <label>Birim rolü<select value={unitRole} onChange={e=>setUnitRole(e.target.value)}>{unitRoles.map(r=><option key={r}>{r}</option>)}</select></label>
        <button className="primary" disabled={busy}>{busy ? "Kaydediliyor…" : "Kullanıcı oluştur"}</button>
      </form>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h3>Kullanıcı listesi</h3><p>{users.length} hesap</p></div><a className="primary" href="/users/invite">＋ Kullanıcı davet et</a></div>
      <div className="table-wrap"><table><thead><tr><th>KULLANICI</th><th>SİSTEM ROLÜ</th><th>BİRİM ÜYELİKLERİ</th><th>HESAP</th><th>MFA</th><th>İŞLEMLER</th></tr></thead>
      <tbody>{users.map(user=><tr key={user.id}><td><b>{user.displayName}</b><small>{user.email}</small></td><td>{user.systemRole}</td><td>{user.memberships.map(m=><div key={m.id}>{m.unit.code} · {m.unit.name} / {m.role}{m.unit.isActive?"":" (pasif)"}</div>)}</td><td>{user.isActive ? "Etkin" : "Pasif"}</td><td>{user.mfaEnabled ? "Etkin" : "Etkin değil"}</td><td><button className="row-action" onClick={()=>startEdit(user)}>Düzenle</button><button className="row-action" onClick={()=>void toggle(user)}>{user.isActive ? "Pasifleştir" : "Etkinleştir"}</button></td></tr>)}</tbody></table></div>
    </section>
    {editingUser && <section className="panel detail-panel">
      <div className="panel-head"><div><h3>Kullanıcı yetkilerini düzenle</h3><p>{editingUser.displayName} · {editingUser.email}</p></div></div>
      <form className="user-edit-form" onSubmit={saveEdit}>
        <label>Sistem rolü<select value={editRole} onChange={e=>setEditRole(e.target.value)}>{roles.map(r=><option key={r}>{r}</option>)}</select></label>
        <div className="membership-edit-list"><b>Birim üyelikleri</b>
          {editMemberships.map((m,i)=><div className="membership-edit-row" key={i}>
            <select aria-label="Organizasyon birimi" value={m.unitId} onChange={e=>setEditMemberships(old=>old.map((x,j)=>j===i?{...x,unitId:e.target.value}:x))}><option value="">Birim seçin</option>{units.map(u=><option key={u.id} value={u.id} disabled={!u.isActive}>{u.code} · {u.name}{u.isActive?"":" (pasif)"}</option>)}</select>
            <select aria-label="Birim rolü" value={m.role} onChange={e=>setEditMemberships(old=>old.map((x,j)=>j===i?{...x,role:e.target.value}:x))}>{unitRoles.map(r=><option key={r}>{r}</option>)}</select>
            <button type="button" className="row-action" onClick={()=>setEditMemberships(old=>old.filter((_,j)=>j!==i))}>Kaldır</button>
          </div>)}
          <button type="button" className="subtle" onClick={()=>setEditMemberships(old=>[...old,{unitId:"",role:"EDITOR"}])}>＋ Birim ekle</button>
        </div>
        <div className="user-edit-actions"><button className="primary" disabled={busy||editMemberships.some(m=>!m.unitId)}>{busy?"Kaydediliyor…":"Değişiklikleri kaydet"}</button><button type="button" className="subtle" onClick={()=>setEditingUser(null)}>Vazgeç</button></div>
      </form>
    </section>}
  </main>;
}
