"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight, Bell, ChevronDown, Clapperboard, Clock3, Film, Image as ImageIcon,
  Layers3, LayoutDashboard, Menu, Mic2, Plus, Sparkles, WandSparkles, X, Zap, LoaderCircle
} from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Mode = "text" | "image" | "avatar" | "story";
type Generation = { id: string; status: string; videoUrl?: string; error?: string; queuePosition?: number | null };
type Project = { title: string; kind: string; date: string; status: "Pronto" | "Em breve"; tone: string };

const projects: Project[] = [
  { title: "Cidade futurista ao entardecer", kind: "Texto para vídeo", date: "Exemplo", status: "Em breve", tone: "violet" },
  { title: "Retrato em movimento", kind: "Imagem para vídeo", date: "Em breve", status: "Em breve", tone: "blue" },
  { title: "Apresentador virtual", kind: "Avatar falante", date: "Em breve", status: "Em breve", tone: "orange" }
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
  const [duration, setDuration] = useState("5");
  const [loading, setLoading] = useState(false);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const selected = useMemo(() => modes.find((item) => item.id === mode)!, [mode]);
  const cost = duration === "10" ? 18 : 10;

  useEffect(() => {
    let active = true;
    getSupabase().auth.getSession().then(({ data }) => {
      if (!active || !data.session) return;
      fetch("/api/account", { headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store" })
        .then((r) => r.json()).then((d) => { if (active && d.profile) setCredits(d.profile.credits); }).catch(() => {});
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!generation?.id || generation.status === "completed" || generation.status === "failed") return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const { data } = await getSupabase().auth.getSession();
        if (!data.session) return;
        const response = await fetch(`/api/generations/status?id=${encodeURIComponent(generation.id)}`, {
          headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível consultar a geração.");
        if (!active) return;
        setGeneration((current) => current ? { ...current, ...result } : current);
        if (result.status === "completed" || result.status === "failed") {
          const accountResponse = await fetch("/api/account", { headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store" });
          const accountData = await accountResponse.json();
          if (active && accountData.profile) setCredits(accountData.profile.credits);
          return;
        }
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : "Falha ao consultar a geração.");
      }
      if (active) timer = setTimeout(poll, 8000);
    };
    timer = setTimeout(poll, 5000);
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [generation?.id, generation?.status]);

  async function handleStart() {
    setNotice("");
    if (mode !== "text") {
      setNotice("Este modo será ativado em uma próxima etapa. A primeira integração disponível é Texto para vídeo.");
      return;
    }
    if (prompt.trim().length < 8) {
      setNotice("Escreva uma descrição com pelo menos 8 caracteres.");
      return;
    }
    setLoading(true);
    setGeneration(null);
    try {
      const { data: { session } } = await getSupabase().auth.getSession();
      if (!session) {
        window.location.href = "/login";
        return;
      }
      const response = await fetch("/api/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ prompt: prompt.trim(), aspectRatio: aspect, duration: Number(duration) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível iniciar a geração.");
      setCredits(typeof result.balance === "number" ? result.balance : credits);
      setGeneration({ id: result.generationId, status: "queued" });
      setNotice("Pedido enviado ao Agnes Video 2.5 Flash. A geração pode levar alguns minutos; esta página acompanhará o processamento.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Erro ao iniciar a geração.");
    } finally {
      setLoading(false);
    }
  }

  const statusText = generation?.status === "queued" ? "Na fila de processamento" : generation?.status === "processing" ? "Criando seu vídeo..." : generation?.status === "completed" ? "Vídeo pronto!" : generation?.status === "failed" ? "A geração falhou" : "";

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
          <a className="nav-item" href="#projects"><Layers3 size={18} /> Meus projetos</a>\n          <a className="nav-item" href="/novelas"><Clapperboard size={18} /> Novo Story <span className="nav-new">GRÁTIS</span></a>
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
          <div className="credit-top"><span>SEU SALDO</span><Zap size={15} /></div>
          <strong>{credits === null ? "Consulte sua conta" : `${credits} créditos disponíveis`}</strong>
          <p>5 segundos custam 10 créditos. 10 segundos custam 18 créditos.</p>
          <div className="credit-meter"><i style={{ width: credits === null ? "0%" : `${Math.min(100, credits / 30 * 100)}%` }} /></div>
          <a className="upgrade-button" href="/account">Minha conta <ArrowUpRight size={15} /></a>
        </div>
        <div className="profile-row"><div className="avatar">N</div><div><strong>Meu workspace</strong><small>Conta Novo AI Studio</small></div><ChevronDown size={16} /></div>
      </aside>

      {menuOpen && <button className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-label="Fechar menu" />}
      <section className="main-area" id="studio">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Abrir menu"><Menu size={20} /></button>
          <div className="breadcrumb">Workspace <span>/</span> <b>Visão geral</b></div>
          <div className="top-actions"><a className="account-link" href="/account">Minha conta</a><div className="status-pill"><i /> Agnes Video 2.5 Flash</div><button className="icon-button" aria-label="Notificações"><Bell size={18} /></button><div className="top-avatar">N</div></div>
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
              <div className="prompt-title"><div><strong>{selected.title}</strong><span>{selected.description}</span></div><span className="powered"><Sparkles size={13} /> AGNES VIDEO 2.5 FLASH</span></div>
              {mode === "text" ? <textarea value={prompt} onChange={(event) => { setPrompt(event.target.value); setNotice(""); }} maxLength={2000} placeholder="Descreva o vídeo que você imagina. Ex.: Uma câmera atravessa lentamente uma cidade futurista iluminada por néons ao anoitecer..." /> : <div className="upload-placeholder"><div className="upload-icon"><Plus size={22} /></div><strong>{mode === "image" ? "Envie uma imagem para animar" : mode === "avatar" ? "Configure seu avatar e roteiro" : "Conte sua história"}</strong><span>Este modo será integrado em uma próxima etapa. Texto para vídeo já está disponível.</span></div>}
              <div className="prompt-controls"><div className="control-group"><label>FORMATO</label><select value={aspect} onChange={(event) => setAspect(event.target.value)}><option>16:9</option><option>9:16</option><option>1:1</option></select></div><div className="control-group"><label>DURAÇÃO</label><select value={duration} onChange={(event) => setDuration(event.target.value)}><option value="5">5 segundos</option><option value="10">10 segundos</option></select></div><button className="generate-button" onClick={handleStart} disabled={loading || (generation?.status === "queued" || generation?.status === "processing")}><Sparkles size={17} /> {loading ? "Enviando..." : "Gerar vídeo"} <ArrowUpRight size={16} /></button></div>
              <div className="prompt-foot"><span><Clock3 size={13} /> {aspect} · {duration} segundos · {cost} créditos</span><span>{prompt.length}/2.000 caracteres</span></div>
              {notice && <div className="notice"><span>i</span>{notice}</div>}
              {generation && <div className="notice generation-notice"><span>{generation.status === "completed" ? "✓" : "i"}</span><div><strong>{statusText}</strong>{generation.status === "queued" || generation.status === "processing" ? <p>Não feche esta página. Estamos consultando o processamento automaticamente.</p> : null}{generation.error ? <p>{generation.error}</p> : null}{generation.status === "completed" && generation.videoUrl ? <div className="generated-video"><video src={generation.videoUrl} controls playsInline /><a href={generation.videoUrl} target="_blank" rel="noreferrer">Abrir ou baixar vídeo <ArrowUpRight size={14} /></a></div> : null}</div></div>}
            </div>
          </section>

          <section className="projects-section" id="projects">
            <div className="section-heading"><div><span className="eyebrow">SEU CONTEÚDO</span><h2>Projetos recentes</h2></div><a className="text-link" href="/account">Ver créditos <ArrowUpRight size={15} /></a></div>
            <div className="project-grid">{projects.map((project, index) => <article className="project-card" key={project.title}><div className={`project-art art-${project.tone}`}><div className="art-glow" /><div className="art-symbol">{index === 0 ? <Film size={30} /> : index === 1 ? <ImageIcon size={30} /> : <Mic2 size={30} />}</div><span className="project-status">{project.status}</span></div><div className="project-info"><div><strong>{project.title}</strong><span>{project.kind}</span></div><small>{project.date}</small></div></article>)}</div>
          </section>

          <section className="bottom-banner"><div className="banner-icon"><Clapperboard size={22} /></div><div><strong>Seu primeiro motor de vídeo está conectado.</strong><p>Texto para vídeo com Agnes Video 2.5 Flash. Os outros modos chegam nas próximas etapas.</p></div><span className="banner-sparkle"><Sparkles size={24} /></span></section>
          <footer>© 2026 Novo AI Studio <span>Feito para dar vida às suas ideias.</span></footer>
        </div>
      </section>
    </main>
  );
}
