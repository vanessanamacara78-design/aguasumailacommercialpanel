import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.0/+esm";

const root = document.querySelector("#app");
const config = window.COMMERCIAL_CONFIG || {};
const supabaseUrl = config.supabaseUrl;
const publishableKey = config.supabasePublishableKey;
let supabase = null;
let currentUser = null;
let currentProfile = null;
let currentView = "overview";
let cache = {};

const nav = [
  ["overview","Visão geral"],["companies","Empresas"],["plans","Planos"],["subscriptions","Subscrições"],
  ["installations","Instalações"],["support","Suporte"],["audit","Auditoria"]
];
const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateText = v => v ? new Date(v).toLocaleDateString("pt-MZ") : "—";
const statusPill = v => `<span class="pill ${escapeHtml(String(v||"").toLowerCase())}">${escapeHtml(v||"—")}</span>`;
const showNotice = (message, error=false) => `<div class="notice ${error?"error":""}">${escapeHtml(message)}</div>`;

function authErrorFromUrl(){
  const params = new URLSearchParams(location.hash.replace(/^#/,""));
  const query = new URLSearchParams(location.search);
  return params.get("error_description") || query.get("error_description") || "";
}

function renderLogin(message="", isError=false){
  root.innerHTML = `<main class="login-wrap"><section class="login-card">
    <div class="brand-mark">AS</div><div class="eyebrow">Gestão central</div>
    <h1>Painel Comercial</h1><p>Acesso reservado à equipa autorizada de administração e suporte.</p>
    ${message?showNotice(message,isError):""}
    <form id="login-form">
      <div class="field"><label for="email">E-mail</label><input id="email" name="email" type="email" autocomplete="username" required placeholder="nome@empresa.com"></div>
      <div class="field"><label for="password">Palavra-passe</label><input id="password" name="password" type="password" autocomplete="current-password" required placeholder="A sua palavra-passe"></div>
      <button class="btn" type="submit">Entrar no painel</button>
    </form>
    <div class="footnote">Acesso por convite. O registo público está desactivado.</div>
  </section></main>`;
  document.querySelector("#login-form").addEventListener("submit", async e=>{
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const button = e.currentTarget.querySelector("button");
    button.disabled=true; button.textContent="A validar…";
    const {error} = await supabase.auth.signInWithPassword({email:form.get("email"),password:form.get("password")});
    if(error){renderLogin("Não foi possível iniciar sessão. Verifique os dados ou confirme se o convite já foi aceite.",true);}
    else {await refreshSession();}
  });
}

async function getRows(table, columns, order="created_at"){
  const result = await supabase.from(table).select(columns).order(order,{ascending:false}).limit(100);
  return result;
}

async function loadData(){
  const queries = await Promise.all([
    getRows("companies","id,legal_name,trade_name,nuit,status,contact_email,created_at"),
    getRows("plans","id,name,billing_period,price,currency,is_active","created_at"),
    getRows("subscriptions","id,company_id,plan_id,status,starts_at,ends_at,created_at"),
    getRows("installations","id,company_id,label,environment,app_url,supabase_project_ref,region,app_version,status,last_health_check_at,created_at"),
    getRows("support_tickets","id,subject,priority,status,created_at"),
    getRows("audit_events","id,action,entity_type,entity_id,occurred_at","occurred_at")
  ]);
  const names=["companies","plans","subscriptions","installations","support","audit"];
  cache={};
  queries.forEach((q,i)=>{cache[names[i]]=q.data||[];cache[names[i]+"Error"]=q.error?.message||"";});
}

function tablePanel(title, headers, rows, emptyText){
  const body=rows.length?rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join("")}</tr>`).join(""):`<tr><td colspan="${headers.length}" class="empty">${escapeHtml(emptyText)}</td></tr>`;
  return `<section class="panel"><div class="panel-head"><h2>${escapeHtml(title)}</h2><span class="muted">${rows.length} registo(s)</span></div><div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div></section>`;
}

function contentForView(){
  const companies=cache.companies||[], plans=cache.plans||[], subs=cache.subscriptions||[], installs=cache.installations||[], tickets=cache.support||[], audit=cache.audit||[];
  if(currentView==="overview"){
    return `<div class="grid">
      <div class="stat"><div class="stat-label">Empresas registadas</div><div class="stat-value">${companies.length}</div><div class="stat-note">Entidades no controlo comercial</div></div>
      <div class="stat"><div class="stat-label">Subscrições activas</div><div class="stat-value">${subs.filter(x=>x.status==="active").length}</div><div class="stat-note">Planos em vigor</div></div>
      <div class="stat"><div class="stat-label">Instalações</div><div class="stat-value">${installs.length}</div><div class="stat-note">Ambientes registados</div></div>
      <div class="stat"><div class="stat-label">Tickets por resolver</div><div class="stat-value">${tickets.filter(x=>!["closed","resolved"].includes(x.status)).length}</div><div class="stat-note">Pedidos de suporte</div></div>
    </div>
    ${tablePanel("Empresas recentes",["Empresa","NUIT","Estado","Criada em"],companies.slice(0,6).map(x=>[`<strong>${escapeHtml(x.trade_name||x.legal_name)}</strong>`,escapeHtml(x.nuit||"—"),statusPill(x.status),dateText(x.created_at)]),"Ainda não existem empresas registadas.")}`;
  }
  if(currentView==="companies") return tablePanel("Empresas",["Nome","NUIT","Contacto","Estado","Registada em"],companies.map(x=>[`<strong>${escapeHtml(x.trade_name||x.legal_name)}</strong>`,escapeHtml(x.nuit||"—"),escapeHtml(x.contact_email||"—"),statusPill(x.status),dateText(x.created_at)]),"Nenhuma empresa registada.");
  if(currentView==="plans") return tablePanel("Planos comerciais",["Plano","Periodicidade","Preço","Estado"],plans.map(x=>[`<strong>${escapeHtml(x.name)}</strong>`,escapeHtml(x.billing_period),`${Number(x.price||0).toLocaleString("pt-MZ")} ${escapeHtml(x.currency||"MZN")}`,statusPill(x.is_active?"active":"inactive")]),"Ainda não existem planos comerciais.");
  if(currentView==="subscriptions") return tablePanel("Subscrições",["Empresa (ID)","Plano (ID)","Estado","Início","Fim"],subs.map(x=>[escapeHtml(x.company_id),escapeHtml(x.plan_id),statusPill(x.status),dateText(x.starts_at),dateText(x.ends_at)]),"Ainda não existem subscrições.");
  if(currentView==="installations") return tablePanel("Instalações",["Instalação","Ambiente","Região","Projecto Supabase","Estado","Última verificação"],installs.map(x=>[`<strong>${escapeHtml(x.label)}</strong>`,escapeHtml(x.environment),escapeHtml(x.region||"—"),escapeHtml(x.supabase_project_ref),statusPill(x.status),dateText(x.last_health_check_at)]),"Ainda não existem instalações ligadas.");
  if(currentView==="support") return tablePanel("Suporte",["Assunto","Prioridade","Estado","Criado em"],tickets.map(x=>[`<strong>${escapeHtml(x.subject)}</strong>`,statusPill(x.priority),statusPill(x.status),dateText(x.created_at)]),"Não existem pedidos de suporte.");
  return tablePanel("Registo de auditoria",["Acção","Entidade","Identificador","Data"],audit.map(x=>[escapeHtml(x.action),escapeHtml(x.entity_type),escapeHtml(x.entity_id||"—"),dateText(x.occurred_at)]),"Ainda não existem eventos de auditoria.");
}

function renderDashboard(){
  const role=currentUser?.app_metadata?.commercial_role;
  const roleNames={owner:"Proprietário",admin:"Administrador",support:"Suporte",viewer:"Consulta"};
  root.innerHTML=`<div class="shell"><header class="topbar"><div class="brand"><div class="brand-mark">AS</div><div><div class="brand-name">Água Sumaila</div><div class="brand-sub">Painel de controlo comercial</div></div></div><div class="top-actions"><span class="user-email">${escapeHtml(currentUser.email)} · ${escapeHtml(roleNames[role]||role)}</span><button id="logout" class="btn ghost">Terminar sessão</button></div></header>
  <div class="layout"><aside class="sidebar"><div class="nav-label">GESTÃO COMERCIAL</div>${nav.map(([id,label])=>`<button class="nav-btn ${currentView===id?"active":""}" data-view="${id}">${label}</button>`).join("")}</aside>
  <main class="content"><div class="page-head"><div><div class="eyebrow">Área reservada</div><h1>${nav.find(x=>x[0]===currentView)?.[1]||"Visão geral"}</h1><p>Gestão independente das instalações e empresas subscritoras.</p></div><button id="refresh" class="btn secondary">Actualizar dados</button></div>
  ${contentForView()}</main></div></div>`;
  document.querySelector("#logout").addEventListener("click",async()=>{await supabase.auth.signOut();currentUser=null;renderLogin();});
  document.querySelector("#refresh").addEventListener("click",async()=>{await loadData();renderDashboard();});
  document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{currentView=b.dataset.view;renderDashboard();}));
}

async function refreshSession(){
  const {data:{session},error}=await supabase.auth.getSession();
  if(error||!session?.user){renderLogin();return;}
  currentUser=session.user;
  const role=currentUser.app_metadata?.commercial_role;
  if(!["owner","admin","support","viewer"].includes(role)){
    root.innerHTML=`<main class="login-wrap"><section class="access-denied"><div class="brand-mark">AS</div><h2>Acesso ainda não autorizado</h2><p>A sua conta está autenticada, mas não tem uma função comercial atribuída em <code>app_metadata.commercial_role</code>. Peça ao proprietário do painel para concluir a autorização.</p><button id="logout" class="btn secondary">Terminar sessão</button></section></main>`;
    document.querySelector("#logout").addEventListener("click",async()=>{await supabase.auth.signOut();renderLogin();});
    return;
  }
  const {data:profile,error:profileError}=await supabase.from("commercial_profiles").select("full_name,role,is_active").eq("user_id",currentUser.id).maybeSingle();
  if(profileError||!profile||!profile.is_active){
    root.innerHTML=`<main class="login-wrap"><section class="access-denied"><h2>Perfil comercial não activo</h2><p>A conta foi autenticada, mas o perfil comercial ainda não está activo ou não pode ser consultado. Contacte o administrador principal.</p><button id="logout" class="btn secondary">Terminar sessão</button></section></main>`;
    document.querySelector("#logout").addEventListener("click",async()=>{await supabase.auth.signOut();renderLogin();});
    return;
  }
  currentProfile=profile;
  await loadData();
  renderDashboard();
}

if(!supabaseUrl||!publishableKey){
  root.innerHTML=`<main class="login-wrap"><section class="login-card"><div class="brand-mark">AS</div><h1>Painel Comercial</h1><p>Configuração de publicação incompleta. Defina as variáveis SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY no serviço Render e publique novamente.</p></section></main>`;
}else{
  supabase=createClient(supabaseUrl,publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
  const authError=authErrorFromUrl();
  if(authError.toLowerCase().includes("otp_expired")) renderLogin("O convite expirou ou já foi utilizado. Solicite o reenvio de um convite novo.",true);
  else if(authError) renderLogin("A confirmação não foi concluída. Solicite um novo convite ao administrador.",true);
  else renderLogin();
  supabase.auth.onAuthStateChange((_event,session)=>{if(session?.user){currentUser=session.user;setTimeout(()=>refreshSession(),0);}});
  refreshSession();
}
