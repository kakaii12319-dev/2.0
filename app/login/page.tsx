"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LoaderCircle, LockKeyhole, Mail, Sparkles } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

export default function LoginPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const supabase = getSupabase();
      if (register) {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: name }, emailRedirectTo: window.location.origin }
        });
        if (error) throw error;
        setMessage("Cadastro iniciado! Se a confirmação de e-mail estiver ativa, confira sua caixa de entrada para confirmar a conta.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = "/account";
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <Link href="/" className="auth-back"><ArrowLeft size={16}/> Voltar ao estúdio</Link>
      <section className="auth-card">
        <div className="auth-logo"><Sparkles size={21}/></div>
        <div className="eyebrow">NOVO AI STUDIO</div>
        <h1>{register ? "Crie sua conta" : "Bem-vindo de volta"}</h1>
        <p>Acesse seu espaço para criar e acompanhar seus projetos.</p>
        <form onSubmit={submit}>
          {register && <label>Seu nome<input value={name} onChange={e=>setName(e.target.value)} placeholder="Como podemos chamar você?" required minLength={2}/></label>}
          <label>E-mail<div className="auth-input"><Mail size={16}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="voce@email.com" required/></div></label>
          <label>Senha<div className="auth-input"><LockKeyhole size={16}/><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Mínimo de 8 caracteres" required minLength={8}/></div></label>
          <button className="auth-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17}/> : <Sparkles size={17}/>} {register ? "Criar conta" : "Entrar"}</button>
        </form>
        {message && <div className="auth-message" role="status">{message}</div>}
        <div className="auth-switch">{register ? "Já tem uma conta?" : "Ainda não tem uma conta?"} <button onClick={()=>{setRegister(!register);setMessage("");}}>{register ? "Entrar" : "Criar conta grátis"}</button></div>
        <small className="auth-foot">Ao continuar, você concorda com os termos de uso e a política de privacidade.</small>
      </section>
    </main>
  );
}
