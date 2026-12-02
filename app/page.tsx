"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight, Bell, ChevronDown, Clapperboard, Clock3, Film, Image as ImageIcon,
  Layers3, LayoutDashboard, Menu, Mic2, Plus, Sparkles, WandSparkles, X, Zap
} from "lucide-react";

type Mode = "text" | "image" | "avatar" | "story";
type Project = { title: string; kind: string; date: string; status: "Pronto" | "Em breve"; tone: string };

const projects: Project[] = [
  { title: "Cidade futurista ao entardecer", kind: "Texto para vídeo", date: "Hoje", status: "Em breve", tone: "violet" },
  { title: "Retrato em movimento", kind: "Imagem para vídeo", date: "Ontem", status: "Em breve", tone: "blue" },
  { title: "Apresentador virtual", kind: "Avatar falante", date: "Ontem", status: "Em breve", tone: "orange" }
];

const modes: { id: Mode; title: string; description: string; icon: typeof Film }[] = [
  { id: "text", title: "Texto para vídeo", description: "Crie uma cena a partir de uma descrição.", icon: Film },
  { id: "image", title: "Imagem para vídeo", description: "Dê movimento às suas imagens.", icon: ImageIcon },
  { id: "avatar", title: "Avatar falante", description: "Crie um apresentador com roteiro e voz.", icon: Mic2 },
  { id: "story", title: "Filme com IA", description: "Planeje cenas para contar uma história.", icon: Clapperboard }
];

export default function Home() {
  const [mode, setMode] = useState<Mode>("text");
  const [prompt, setPrompt] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [aspect, setAspect] = useState("16:9");
  const [duration, setDuration] = useState("5 segundos");
  const selected = useMemo(() => modes.find((item) => item.id === mode)!, [mode]);

  function handleStart() {
    if (mode === "text" && prompt.trim().length < 8) {
      setNotice("Escreva uma descrição um pouco mais detalhada para continuar.");
      return;
    }
    setNotice("O estúdio visual está preparado. A geração real será ativada após conectarmos um provedor de vídeo e configurarmos as credenciais.");
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Sparkles size={19} /></div>
          <div><strong>novo<span>.</span></strong><small>AI STUDIO</small></div>
          <button className="icon-button mobile-close" onClick={() => setMenuOpen(false)} aria-label="Fechar menu"><X size={18} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list">
          <a className="nav-item active" href="#studio"><LayoutDashboard size={18} /> Visão geral</a>
          <a className="nav-item" href="#studio"><WandSparkles size={18} /> Criar com IA <span className="nav-new">NOVO</span></a>
          <a className="nav-item" href="#projects"><Layers3 size={18} /> Meus projetos</a>
        </nav>
        <div className="workspace-label tools-label">FERRAMENTAS</div>
        <nav className="nav-list">
          {modes.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={`nav-item nav-button ${mode === item.id ? "selected" : ""}`} onClick={() => { setMode(item.id); setMenuOpen(false); }}><Icon size={18} /> {item.title}</button>;
          })}
        </nav>
        <div className="sidebar-spacer" />
        <div className="credit-card">
          <div className="credit-top"><span>SEU PLANO</span><Zap size={15} /></div>
          <strong>Plano gratuito</strong>
          <p>Seus créditos de teste estarão disponíveis quando a geração estiver conectada.</p>
          <div className="credit-meter"><i /></div>
          <button className="upgrade-button" onClick={() => setNotice("Os planos e pagamentos serão habilitados na próxima etapa.")}>Conhecer planos <ArrowUpRight size={15} /></button>
        </div>
        <div className="profile-row"><div className="avatar">N</div><div><strong>Meu workspace</strong><small>Conta de demonstração</small></div><ChevronDown size={16} /></div>
      </aside>

      {menuOpen && <button className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-label="Fechar menu" />}
      <section className="main-area" id="studio">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Abrir menu"><Menu size={20} /></button>
          <div className="breadcrumb">Workspace <span>/</span> <b>Visão geral</b></div>
          <div className="top-actions"><a className="account-link" href="/login">Entrar / Criar conta</a><div className="status-pill"><i /> Ambiente de demonstração</div><button className="icon-button" aria-label="Notificações"><Bell size={18} /></button><div className="top-avatar">N</div></div>
        </header>

        <div className="content-wrap">
          <section className="welcome-row">
            <div><div className="eyebrow"><Sparkles size={14} /> SEU ESTÚDIO CRIATIVO</div><h1>Ideias incríveis.<br /><span>Feitas com IA.</span></h1><p>Transforme sua imaginação em conteúdo visual. O próximo grande projeto começa aqui.</p></div>
            <div className="welcome-orb"><div className="orb-core"><Sparkles size={35} /></div><i className="orb-ring ring-one" /><i className="orb-ring ring-two" /><i className="orb-dot dot-one" /><i className="orb-dot dot-two" /></div>
          </section>

          <section className="studio-panel">
            <div className="section-heading"><div><span className="eyebrow">COMECE A CRIAR</span><h2>O que vamos criar hoje?</h2></div><span className="step-label">01 <i /> 02 <i /> 03</span></div>
            <div className="mode-grid">
              {modes.map((item) => {
                const Icon = item.icon;
                return <button key={item.id} className={`mode-card ${mode === item.id ? "mode-active" : ""}`} onClick={() => { setMode(item.id); setNotice(""); }}><span className="mode-icon"><Icon size={20} /></span><span className="mode-copy"><strong>{item.title}</strong><small>{item.description}</small></span><span className="mode-check">{mode === item.id ? "●" : "○"}</span></button>;
              })}
            </div>
            <div className="prompt-area">
              <div className="prompt-title"><div><strong>{selected.title}</strong><span>{selected.description}</span></div><span className="powered"><Sparkles size={13} /> NOVO AI</span></div>
              {mode === "text" || mode === "story" ? <textarea value={prompt} onChange={(event) => { setPrompt(event.target.value); setNotice(""); }} placeholder={mode === "story" ? "Conte sua história. Ex.: Uma exploradora encontra uma cidade escondida nas nuvens..." : "Descreva o vídeo que você imagina. Ex.: Uma câmera atravessa lentamente uma cidade futurista iluminada por néons ao anoitecer..."} /> : <div className="upload-placeholder"><div className="upload-icon"><Plus size={22} /></div><strong>{mode === "image" ? "Envie uma imagem para animar" : "Configure seu avatar e roteiro"}</strong><span>{mode === "image" ? "PNG ou JPG · O envio será ativado com o armazenamento." : "A seleção de avatar, voz e roteiro será ativada na integração."}</span></div>}
              <div className="prompt-controls"><div className="control-group"><label>FORMATO</label><select value={aspect} onChange={(event) => setAspect(event.target.value)}><option>16:9</option><option>9:16</option><option>1:1</option></select></div><div className="control-group"><label>DURAÇÃO</label><select value={duration} onChange={(event) => setDuration(event.target.value)}><option>5 segundos</option><option>10 segundos</option><option>15 segundos</option></select></div><button className="generate-button" onClick={handleStart}><Sparkles size={17} /> Preparar criação <ArrowUpRight size={16} /></button></div>
              {notice && <div className="notice"><span>i</span>{notice}</div>}
              <div className="prompt-foot"><span><Clock3 size={13} /> Prévia de configuração · {aspect} · {duration}</span><span>Geração real: integração pendente</span></div>
            </div>
          </section>

          <section className="projects-section" id="projects">
            <div className="section-heading"><div><span className="eyebrow">SEU CONTEÚDO</span><h2>Projetos recentes</h2></div><button className="text-link" onClick={() => setNotice("Seu histórico completo aparecerá aqui quando a conta estiver conectada.")}>Ver todos <ArrowUpRight size={15} /></button></div>
            <div className="project-grid">{projects.map((project, index) => <article className="project-card" key={project.title}><div className={`project-art art-${project.tone}`}><div className="art-glow" /><div className="art-symbol">{index === 0 ? <Film size={30} /> : index === 1 ? <ImageIcon size={30} /> : <Mic2 size={30} />}</div><span className="project-status">{project.status}</span></div><div className="project-info"><div><strong>{project.title}</strong><span>{project.kind}</span></div><small>{project.date}</small></div></article>)}</div>
          </section>

          <section className="bottom-banner"><div className="banner-icon"><Clapperboard size={22} /></div><div><strong>Um estúdio. Muitas possibilidades.</strong><p>Estamos preparando as integrações para transformar suas ideias em criações reais.</p></div><span className="banner-sparkle"><Sparkles size={24} /></span></section>
          <footer>© 2026 Novo AI Studio <span>Feito para dar vida às suas ideias.</span></footer>
        </div>
      </section>
    </main>
  );
}
