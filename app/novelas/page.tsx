"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clapperboard, Download, Film, ImagePlus, LoaderCircle, Play, Plus, Sparkles, Trash2 } from "lucide-react";

type Character = { id: string; name: string; description: string; photo: string };
type Scene = { id: string; url: string; caption: string; characterId: string };

export default function NovelasPage() {
  const [title, setTitle] = useState("Minha primeira novelinha");
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [cast, setCast] = useState<Character[]>([]);
  const [characterName, setCharacterName] = useState("");
  const [characterDescription, setCharacterDescription] = useState("");
  const [seconds, setSeconds] = useState(4);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const characterInput = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    try { const saved = localStorage.getItem("novo-story-cast"); if (saved) setCast(JSON.parse(saved)); } catch { /* ignore invalid local data */ }
  }, []);

  useEffect(() => {
    try { localStorage.setItem("novo-story-cast", JSON.stringify(cast)); } catch { setError("O armazenamento do iPhone está cheio. Tente uma foto menor."); }
  }, [cast]);

  async function addCharacter(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    if (!characterName.trim()) { setError("Digite o nome do personagem antes de adicionar a foto."); return; }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const image = new Image(); const temp = URL.createObjectURL(file);
      image.onload = () => {
        const canvas = document.createElement("canvas"); const ratio = Math.min(1, 600 / Math.max(image.width, image.height));
        canvas.width = Math.round(image.width * ratio); canvas.height = Math.round(image.height * ratio);
        const ctx = canvas.getContext("2d"); if (!ctx) { URL.revokeObjectURL(temp); reject(new Error("Não foi possível preparar a foto.")); return; }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height); URL.revokeObjectURL(temp); resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      image.onerror = () => { URL.revokeObjectURL(temp); reject(new Error("Não foi possível abrir essa foto.")); }; image.src = temp;
    });
    const character = { id: crypto.randomUUID(), name: characterName.trim(), description: characterDescription.trim(), photo: dataUrl };
    setCast(current => [...current, character]); setCharacterName(""); setCharacterDescription(""); setError("");
  }

  function addCharacterScene(character: Character) {
    if (scenes.length >= 8) return;
    setScenes(current => [...current, { id: crypto.randomUUID(), url: character.photo, caption: "", characterId: character.id }]);
    setVideoUrl(""); setError("");
  }

  function addFiles(files: FileList | null) {
    if (!files) return;
    const incoming = Array.from(files).filter((file) => file.type.startsWith("image/")).slice(0, Math.max(0, 8 - scenes.length));
    const next = incoming.map((file) => ({ id: crypto.randomUUID(), url: URL.createObjectURL(file), caption: "", characterId: "" }));
    setScenes((current) => [...current, ...next].slice(0, 8));
    setError("");
    setVideoUrl("");
  }

  function updateCaption(id: string, caption: string) {
    setScenes((current) => current.map((scene) => scene.id === id ? { ...scene, caption } : scene));
    setVideoUrl("");
  }

  function updateSceneCharacter(id: string, characterId: string) { setScenes(current => current.map(scene => scene.id === id ? { ...scene, characterId } : scene)); setVideoUrl(""); }

  function removeCharacter(id: string) { setCast(current => current.filter(character => character.id !== id)); setScenes(current => current.map(scene => scene.characterId === id ? { ...scene, characterId: "" } : scene)); }

  function removeScene(id: string) {
    setScenes((current) => current.filter((scene) => scene.id !== id));
    setVideoUrl("");
  }

  async function createMovie() {
    if (!scenes.length || busy) return;
    setBusy(true);
    setError("");
    setVideoUrl("");
    setProgress("Preparando as cenas...");
    try {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("Não foi possível preparar a tela do vídeo.");
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Este navegador não liberou o canvas.");
      const loaded = await Promise.all(scenes.map((scene) => new Promise<{ scene: Scene; image: HTMLImageElement }>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve({ scene, image });
        image.onerror = () => reject(new Error("Uma das imagens não pôde ser aberta."));
        image.src = scene.url;
      })));

      const stream = canvas.captureStream(24);
      const mime = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error("Este navegador não oferece gravação de vídeo compatível. Tente no Safari atualizado.");
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4500000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("O navegador interrompeu a gravação."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      });

      canvas.width = 1280;
      canvas.height = 720;
      recorder.start(250);
      const totalFrames = Math.max(1, Math.round(seconds * 24));
      for (let sceneIndex = 0; sceneIndex < loaded.length; sceneIndex++) {
        const { scene, image } = loaded[sceneIndex];
        setProgress(`Montando cena ${sceneIndex + 1} de ${loaded.length}...`);
        for (let frame = 0; frame < totalFrames; frame++) {
          const t = frame / Math.max(1, totalFrames - 1);
          const scale = 1.02 + t * 0.10;
          const imageRatio = image.width / image.height;
          const canvasRatio = canvas.width / canvas.height;
          let drawWidth = canvas.width;
          let drawHeight = canvas.height;
          if (imageRatio > canvasRatio) drawHeight = canvas.height;
          else drawWidth = canvas.width;
          const coverScale = Math.max(canvas.width / image.width, canvas.height / image.height) * scale;
          drawWidth = image.width * coverScale;
          drawHeight = image.height * coverScale;
          const drift = sceneIndex % 2 === 0 ? t : 1 - t;
          const x = (canvas.width - drawWidth) / 2 + (drift - 0.5) * 28;
          const y = (canvas.height - drawHeight) / 2;
          context.fillStyle = "#090a0f";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.save();
          context.beginPath();
          context.rect(0, 0, canvas.width, canvas.height);
          context.clip();
          context.drawImage(image, x, y, drawWidth, drawHeight);
          context.restore();

          const fade = Math.min(1, frame / 18, (totalFrames - frame) / 18);
          context.fillStyle = `rgba(0,0,0,${0.22 + (1 - Math.max(0, fade)) * 0.25})`;
          context.fillRect(0, 0, canvas.width, canvas.height);
          const caption = scene.caption.trim();
          if (caption) {
            context.fillStyle = "rgba(0,0,0,0.62)";
            context.fillRect(0, canvas.height - 164, canvas.width, 164);
            context.fillStyle = "#ffffff";
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.font = "600 34px Arial";
            const words = caption.split(/\s+/);
            const lines: string[] = [];
            let line = "";
            for (const word of words) {
              const test = line ? line + " " + word : word;
              if (context.measureText(test).width > 1120 && line) { lines.push(line); line = word; }
              else line = test;
            }
            if (line) lines.push(line);
            lines.slice(0, 3).forEach((text, index) => context.fillText(text, canvas.width / 2, canvas.height - 112 + index * 42));
          }
          if (sceneIndex === 0 && frame < 48 && title.trim()) {
            context.fillStyle = `rgba(8,9,15,${0.55 * (1 - frame / 48)})`;
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.fillStyle = "#ffffff";
            context.textAlign = "center";
            context.font = "700 48px Arial";
            context.fillText(title.trim().slice(0, 48), canvas.width / 2, canvas.height / 2);
          }
          await new Promise<void>((resolve) => setTimeout(resolve, 1000 / 24));
        }
      }
      recorder.stop();
      const blob = await finished;
      stream.getTracks().forEach((track) => track.stop());
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      setProgress("Episódio pronto! O vídeo foi criado no seu aparelho.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível montar o vídeo.");
      setProgress("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="novel-shell">
      <header className="novel-header">
        <a href="/" className="novel-back"><ArrowLeft size={17} /> Voltar ao Novo AI Studio</a>
        <div className="novel-brand"><span><Clapperboard size={18} /></span><b>NOVO <i>STORY</i></b></div>
        <span className="novel-free">SEM API · SEM CRÉDITOS</span>
      </header>
      <div className="novel-content">
        <div className="novel-intro">
          <span className="novel-kicker"><Sparkles size={14} /> ESTÚDIO DE NOVELINHAS</span>
          <h1>Dê vida à sua <em>história.</em></h1>
          <p>Monte cenas com suas imagens, movimento cinematográfico e legendas. A montagem acontece no próprio navegador, sem chamar uma API paga.</p>
        </div>
        <section className="novel-panel">
          <label className="novel-label" htmlFor="story-title">NOME DA NOVELA</label>
          <input id="story-title" className="novel-title-input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={48} />
          <div className="novel-section-head"><div><b>01. Elenco da novela</b><small>Cadastre cada personagem uma vez e use a mesma referência nas cenas.</small></div></div>
          <div className="novel-cast-form">
            <input className="novel-title-input" placeholder="Nome do personagem (ex.: Ana)" value={characterName} onChange={e => setCharacterName(e.target.value)} maxLength={35} />
            <input className="novel-title-input" placeholder="Aparência (ex.: cabelo castanho, olhos verdes...)" value={characterDescription} onChange={e => setCharacterDescription(e.target.value)} maxLength={180} />
            <input ref={characterInput} type="file" accept="image/*" hidden onChange={e => { void addCharacter(e.target.files?.[0]).catch(err => setError(err instanceof Error ? err.message : "Não foi possível salvar o personagem.")); e.currentTarget.value = ""; }} />
            <button className="novel-add" onClick={() => characterInput.current?.click()}><Plus size={16} /> Salvar personagem com foto</button>
          </div>
          {cast.length > 0 && <div className="novel-cast">{cast.map(character => <article className="novel-character" key={character.id}><img src={character.photo} alt={character.name} /><div><b>{character.name}</b><small>{character.description || "Referência visual salva"}</small><button onClick={() => addCharacterScene(character)} disabled={scenes.length >= 8}>Usar foto em uma cena</button></div><button className="novel-remove-character" onClick={() => removeCharacter(character.id)} aria-label="Excluir personagem">×</button></article>)}</div>}
          <div className="novel-section-head"><div><b>02. Suas cenas</b><small>Adicione até 8 imagens ou reutilize fotos do elenco.</small></div><button className="novel-add" onClick={() => fileInput.current?.click()} disabled={scenes.length >= 8}><Plus size={16} /> Adicionar imagens</button></div>
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(event) => { addFiles(event.target.files); event.currentTarget.value = ""; }} />
          {scenes.length === 0 ? <button className="novel-drop" onClick={() => fileInput.current?.click()}><ImagePlus size={28} /><b>Toque para adicionar suas imagens</b><span>Fotos do iPhone · JPG, PNG ou WebP</span></button> : <div className="novel-scenes">{scenes.map((scene, index) => <article className="novel-scene" key={scene.id}><div className="novel-thumb"><img src={scene.url} alt={`Cena ${index + 1}`} /><span>CENA {String(index + 1).padStart(2, "0")}</span><button onClick={() => removeScene(scene.id)} aria-label="Remover cena"><Trash2 size={14} /></button></div><label>PERSONAGEM DESTA CENA</label><select className="novel-select" value={scene.characterId} onChange={event => updateSceneCharacter(scene.id, event.target.value)}><option value="">Sem personagem vinculado</option>{cast.map(character => <option key={character.id} value={character.id}>{character.name}</option>)}</select><label>FALA / LEGENDA DA CENA</label><textarea value={scene.caption} onChange={(event) => updateCaption(scene.id, event.target.value)} maxLength={150} placeholder="Ex.: Eu nunca imaginei que você fosse voltar..." /></article>)}</div>}
          <div className="novel-section-head novel-settings-head"><div><b>03. Ritmo do episódio</b><small>Movimento suave de câmera em cada imagem.</small></div></div>
          <label className="novel-label" htmlFor="scene-duration">DURAÇÃO DE CADA CENA</label>
          <select id="scene-duration" className="novel-select" value={seconds} onChange={(event) => setSeconds(Number(event.target.value))}><option value={3}>3 segundos</option><option value={4}>4 segundos</option><option value={5}>5 segundos</option><option value={6}>6 segundos</option></select>
          <button className="novel-create" onClick={createMovie} disabled={!scenes.length || busy}>{busy ? <LoaderCircle className="novel-spin" size={18} /> : <Play size={18} />}{busy ? "Montando episódio..." : "Criar meu episódio"}</button>
          {progress && <p className="novel-progress">{progress}</p>}
          {error && <p className="novel-error">{error}</p>}
          {videoUrl && <div className="novel-result"><video src={videoUrl} controls playsInline /><a href={videoUrl} download={`${title.trim().replace(/[^a-z0-9-_]+/gi, "-") || "novela"}.mp4`}><Download size={17} /> Salvar episódio no iPhone</a><small>O formato final depende do suporte de vídeo do navegador.</small></div>}
        </section>
        <p className="novel-note">O elenco fica salvo neste navegador do iPhone. Você pode reutilizar a mesma foto de referência nas cenas; a geração automática de novas poses mantendo o rosto ainda depende de um modelo de imagem.</p>
      </div>
      <canvas ref={canvasRef} className="novel-canvas" />
      <style jsx>{`
        .novel-shell{min-height:100vh;background:radial-gradient(ellipse at 70% -10%,#44306b55,transparent 42%),#090a0f;color:#f4f5fb;font-family:Arial,sans-serif}.novel-header{height:68px;border-bottom:1px solid #272938;display:flex;align-items:center;justify-content:space-between;padding:0 clamp(16px,4vw,54px)}.novel-back{display:flex;align-items:center;gap:8px;color:#aeb0c0;text-decoration:none;font-size:12px}.novel-brand{display:flex;align-items:center;gap:9px;font-size:13px;letter-spacing:1px}.novel-brand>span{width:32px;height:32px;border-radius:9px;background:linear-gradient(140deg,#b19aff,#7051df);display:grid;place-items:center}.novel-brand i{font-style:normal;color:#ad94ff}.novel-free{font-size:9px;color:#8ce0b6;border:1px solid #315442;background:#12251d;border-radius:20px;padding:7px 10px}.novel-content{max-width:850px;margin:auto;padding:48px 20px 45px}.novel-intro{text-align:center;margin-bottom:30px}.novel-kicker{display:inline-flex;align-items:center;gap:7px;color:#b69dff;font-size:10px;letter-spacing:1.7px;font-weight:bold}.novel-intro h1{font-size:clamp(32px,6vw,48px);letter-spacing:-2px;margin:14px 0 9px}.novel-intro h1 em{font-style:normal;color:#a98bff}.novel-intro p{max-width:590px;margin:auto;color:#969aaa;font-size:13px;line-height:1.7}.novel-panel{padding:25px;border:1px solid #2b2d3d;background:linear-gradient(145deg,#151722,#10121a);border-radius:16px}.novel-label{display:block;color:#85899a;font-size:9px;letter-spacing:1.3px;font-weight:bold;margin-bottom:8px}.novel-title-input,.novel-select{width:100%;height:43px;border:1px solid #303344;border-radius:8px;background:#0e1018;color:#f4f5fb;padding:0 12px;font-size:13px;outline:none}.novel-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:25px 0 14px}.novel-section-head b,.novel-section-head small{display:block}.novel-section-head b{font-size:13px}.novel-section-head small{font-size:10px;color:#85899a;margin-top:5px}.novel-add{display:flex;align-items:center;gap:7px;border:1px solid #5d4c88;background:#28213b;color:#d8ccff;padding:9px 12px;border-radius:7px;font-size:10px}.novel-add:disabled{opacity:.4}.novel-drop{width:100%;min-height:155px;border:1px dashed #51456f;border-radius:10px;background:#12131e;color:#bcaaff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}.novel-drop b{font-size:12px;color:#e5e1f5}.novel-drop span{font-size:10px;color:#85899a}.novel-cast-form{display:grid;gap:8px;margin-bottom:12px}.novel-cast-form .novel-add{justify-content:center;min-height:38px}.novel-cast{display:grid;gap:8px;margin:12px 0 20px}.novel-character{display:flex;align-items:center;gap:10px;padding:9px;border:1px solid #303344;background:#11131c;border-radius:9px;position:relative}.novel-character img{width:58px;height:58px;object-fit:cover;border-radius:7px}.novel-character>div{min-width:0;display:grid;gap:4px;flex:1}.novel-character b{font-size:12px}.novel-character small{font-size:9px;color:#9296a8;overflow-wrap:anywhere}.novel-character>div button{justify-self:start;border:0;background:#29213e;color:#d8ccff;border-radius:5px;padding:6px 8px;font-size:9px}.novel-remove-character{border:0;background:transparent;color:#ffadb5;font-size:20px;padding:4px}.novel-scene .novel-select{height:34px;font-size:10px;max-width:none;margin-bottom:5px}.novel-scenes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.novel-scene{min-width:0;border:1px solid #292c3b;background:#11131c;padding:9px;border-radius:9px}.novel-thumb{height:150px;position:relative;border-radius:6px;overflow:hidden;background:#08090d}.novel-thumb img{width:100%;height:100%;object-fit:cover}.novel-thumb>span{position:absolute;top:8px;left:8px;background:#08090dcc;border-radius:4px;padding:5px 7px;font-size:8px;letter-spacing:1px}.novel-thumb button{position:absolute;right:8px;top:8px;border:0;border-radius:5px;background:#160f17dd;color:#ffb5be;padding:7px}.novel-scene>label{display:block;font-size:8px;letter-spacing:1px;color:#85899a;margin:12px 0 7px}.novel-scene textarea{width:100%;min-height:58px;resize:vertical;border:1px solid #303344;border-radius:6px;background:#0d0f17;color:#f4f5fb;padding:9px;font-size:11px;line-height:1.5}.novel-settings-head{margin-top:28px}.novel-select{max-width:220px}.novel-create{width:100%;height:48px;margin-top:23px;border:0;border-radius:8px;background:linear-gradient(100deg,#a68aff,#7656df);color:white;display:flex;align-items:center;justify-content:center;gap:10px;font-size:12px;font-weight:bold}.novel-create:disabled{opacity:.5;cursor:wait}.novel-spin{animation:novelspin 1s linear infinite}@keyframes novelspin{to{transform:rotate(360deg)}}.novel-progress,.novel-error{font-size:11px;text-align:center;margin:13px 0 0;color:#c9baff}.novel-error{color:#ffadb5}.novel-result{margin-top:20px;display:grid;gap:12px}.novel-result video{width:100%;max-height:480px;border-radius:9px;background:#050609}.novel-result a{display:flex;align-items:center;justify-content:center;gap:8px;height:43px;border-radius:7px;background:#1c3328;border:1px solid #38634b;color:#a4edc1;text-decoration:none;font-size:11px;font-weight:bold}.novel-result small{color:#85899a;text-align:center;font-size:9px}.novel-note{max-width:700px;margin:17px auto 0;text-align:center;color:#777d90;font-size:10px;line-height:1.7}.novel-canvas{position:fixed;left:-9999px;top:0;width:1px;height:1px;pointer-events:none}@media(max-width:600px){.novel-header{height:60px;padding:0 12px}.novel-back{font-size:0;gap:0}.novel-back svg{width:20px;height:20px}.novel-brand{font-size:11px}.novel-free{font-size:8px;padding:6px 7px}.novel-content{padding:30px 13px}.novel-intro p{font-size:11px}.novel-panel{padding:15px}.novel-scenes{grid-template-columns:1fr}.novel-thumb{height:180px}.novel-section-head{align-items:flex-start}.novel-section-head small{max-width:210px;line-height:1.5}.novel-add{font-size:9px;padding:8px}.novel-select{max-width:none}}
      `}</style>
    </main>
  );
}
