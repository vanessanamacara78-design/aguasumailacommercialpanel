import { useEffect, useMemo, useState } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

type Section = "overview" | "companies" | "plans" | "subscriptions" | "installations" | "tickets";
const sections: { id: Section; label: string; table?: string }[] = [
  { id: "overview", label: "Visão geral" },
  { id: "companies", label: "Empresas", table: "companies" },
  { id: "plans", label: "Planos", table: "plans" },
  { id: "subscriptions", label: "Subscrições", table: "subscriptions" },
  { id: "installations", label: "Instalações", table: "installations" },
  { id: "tickets", label: "Suporte", table: "support_tickets" },
];
type RowData = Record<string, unknown>;

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [section, setSection] = useState<Section>("overview");
  const [rows, setRows] = useState<RowData[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [configError, setConfigError] = useState("");

  useEffect(() => {
    if (!supabase) { setConfigError("Falta configurar VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de publicação."); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const role = useMemo(() => {
    const value = session?.user.app_metadata?.commercial_role;
    return typeof value === "string" ? value : "";
  }, [session]);

  useEffect(() => {
    if (!supabase || !session) return;
    if (!["owner", "admin", "support", "viewer"].includes(role)) {
      setMessage("A conta autenticada ainda não tem um perfil comercial autorizado. Solicite ao proprietário que atribua a função em app_metadata.");
      return;
    }
    void loadOverview();
  }, [session, role]);

  async function loadOverview() {
    if (!supabase) return;
    setLoading(true); setMessage("");
    const tables = ["companies", "plans", "subscriptions", "installations", "support_tickets"];
    const results = await Promise.all(tables.map(async (table) => {
      const { count, error } = await supabase!.from(table).select("*", { count: "exact", head: true });
      return { table, count: count ?? 0, error };
    }));
    const errors = results.filter((item) => item.error);
    if (errors.length) setMessage("Não foi possível carregar alguns indicadores. Verifique as permissões RLS e o perfil comercial.");
    setCounts(Object.fromEntries(results.map(({ table, count }) => [table, count])));
    setLoading(false);
  }

  async function loadTable(table: string) {
    if (!supabase) return;
    setLoading(true); setRows([]); setMessage("");
    const { data, error } = await supabase.from(table).select("*").limit(100);
    if (error) setMessage("Não foi possível consultar este módulo. Confirme a função da conta e as políticas de acesso.");
    else setRows((data ?? []) as RowData[]);
    setLoading(false);
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault(); if (!supabase) return;
    setLoading(true); setMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setMessage("Não foi possível iniciar sessão. Verifique o convite, o e-mail e a palavra-passe.");
    setLoading(false);
  }

  async function signOut() { await supabase?.auth.signOut(); setRows([]); setCounts({}); setSection("overview"); }

  function selectSection(id: Section) {
    setSection(id); setRows([]);
    const table = sections.find((item) => item.id === id)?.table;
    if (table) void loadTable(table);
    else void loadOverview();
  }

  if (!session) return <main className="login-shell"><section className="login-card">
    <div className="brand-mark">AS</div><p className="eyebrow">GESTÃO CENTRAL</p><h1>Painel Comercial</h1>
    <p className="muted">Acesso reservado à equipa autorizada.</p>
    {configError && <div className="notice warning">{configError}</div>}
    <form onSubmit={signIn}><label>E-mail<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
    <label>Palavra-passe<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
    <button disabled={loading || !supabase}>{loading ? "A autenticar…" : "Entrar"}</button></form>
    {message && <div className="notice">{message}</div>}
    <p className="footnote">Autenticação protegida pelo Supabase comercial.</p>
  </section></main>;

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><span className="brand-mark small">AS</span><div><strong>Água Sumaila</strong><small>Painel Comercial</small></div></div>
      <nav>{sections.map((item) => <button key={item.id} className={section === item.id ? "nav-item active" : "nav-item"} onClick={() => selectSection(item.id)}>{item.label}</button>)}</nav>
      <div className="sidebar-bottom"><span className="role">{role || "sem função"}</span><button className="logout" onClick={signOut}>Terminar sessão</button></div>
    </aside>
    <main className="content"><header><div><p className="eyebrow">CENTRO DE CONTROLO</p><h1>{sections.find((item) => item.id === section)?.label}</h1></div><span className="user-email">{session.user.email}</span></header>
      {message && <div className="notice">{message}</div>}
      {section === "overview" ? <><p className="muted">Resumo da plataforma e das empresas instaladas.</p><div className="stats">{[{key:"companies",label:"Empresas"},{key:"plans",label:"Planos"},{key:"subscriptions",label:"Subscrições"},{key:"installations",label:"Instalações"},{key:"support_tickets",label:"Pedidos de suporte"}].map((item) => <article className="stat" key={item.key}><span>{item.label}</span><strong>{loading ? "…" : counts[item.key] ?? "—"}</strong></article>)}</div><button className="secondary" onClick={loadOverview}>Actualizar indicadores</button></> :
      <><p className="muted">Registos apresentados até ao limite de 100 linhas. Acesso controlado pelas políticas RLS.</p>{loading ? <p>A carregar…</p> : rows.length ? <div className="table-wrap"><table><thead><tr>{Object.keys(rows[0]).filter((key) => !key.includes("secret") && !key.includes("token")).map((key) => <th key={key}>{key}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={String(row.id ?? index)}>{Object.entries(row).filter(([key]) => !key.includes("secret") && !key.includes("token")).map(([key, value]) => <td key={key}>{value === null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value)}</td>)}</tr>)}</tbody></table></div> : <div className="empty">Sem registos para apresentar ou ainda sem permissões para este módulo.</div>}</>}
      <footer>Ambiente comercial isolado · Supabase {supabaseUrl ? new URL(supabaseUrl).hostname : "não configurado"}</footer>
    </main>
  </div>;
}
