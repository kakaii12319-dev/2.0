"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Clock3, Coins, LogOut, RefreshCw, Sparkles, UserRound, Wallet } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type AccountData = { user: { id: string; email?: string }; profile: { full_name: string | null; credits: number; plan: string; created_at: string } };
type Transaction = { id: string; amount: number; reason: string; created_at: string };

export default function AccountPage() {
  const router = useRouter();
  const [account, setAccount] = useState<AccountData | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadAccount() {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabase();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/login"); return; }
      const response = await fetch("/api/account", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
      const result = await response.json();
      if (!response.ok) { const diagnostic = [result.error, result.code ? `Código: ${result.code}` : "", result.details ? `Detalhes: ${result.details}` : "", result.hint ? `Orientação: ${result.hint}` : ""].filter(Boolean).join(" "); throw new Error(diagnostic || "Não foi possível carregar sua conta."); }
      setAccount(result);
      const { data, error: historyError } = await supabase.from("credit_transactions").select("id, amount, reason, created_at").order("created_at", { ascending: false }).limit(10);
      if (historyError) throw historyError;
      setTransactions(data || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar sua conta.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadAccount(); }, []);

  async function signOut() {
    await getSupabase().auth.signOut();
    router.replace("/login");
  }

  return (
    <main className="account-shell">
      <header className="account-header">
        <Link href="/" className="account-brand"><span><Sparkles size={18}/></span><b>novo<span>.</span></b><small>AI STUDIO</small></Link>
        <Link href="/" className="account-back"><ArrowLeft size={15}/> Voltar ao estúdio</Link>
      </header>
      <div className="account-content">
        <div className="account-heading"><div><div className="eyebrow"><UserRound size={14}/> ÁREA DO USUÁRIO</div><h1>Minha conta</h1><p>Acompanhe seu plano, seus créditos e a atividade da sua conta.</p></div><button className="account-refresh" onClick={loadAccount}><RefreshCw size={15}/> Atualizar</button></div>
        {loading ? <div className="account-state"><RefreshCw className="spin" size={22}/> Carregando seus dados...</div> : error ? <div className="account-error">{error}<button onClick={loadAccount}>Tentar novamente</button></div> : account && <>
          <section className="account-summary">
            <article className="account-balance"><div className="account-card-label"><Wallet size={16}/> SALDO DE CRÉDITOS</div><strong>{account.profile.credits}</strong><span>créditos disponíveis</span><div className="balance-foot"><Coins size={14}/> Créditos da sua conta</div></article>
            <article className="account-info-card"><div className="account-card-label"><UserRound size={16}/> PERFIL</div><strong>{account.profile.full_name || "Usuário Novo AI"}</strong><span>{account.user.email}</span><div className="account-info-bottom">Membro desde {new Date(account.profile.created_at).toLocaleDateString("pt-BR")}</div></article>
            <article className="account-info-card"><div className="account-card-label"><Sparkles size={16}/> SEU PLANO</div><strong className="plan-name">{account.profile.plan === "free" ? "Gratuito" : account.profile.plan}</strong><span>Plano atual</span><div className="account-info-bottom">Você pode conhecer os próximos planos em breve.</div></article>
          </section>
          <section className="history-card"><div className="history-heading"><div><div className="eyebrow"><Clock3 size={13}/> MOVIMENTAÇÕES</div><h2>Histórico de créditos</h2></div><span>Últimas 10 movimentações</span></div>
            {transactions.length ? <div className="transaction-list">{transactions.map(item => <div className="transaction-row" key={item.id}><div className={item.amount >= 0 ? "transaction-icon positive" : "transaction-icon negative"}>{item.amount >= 0 ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={17}/>}</div><div className="transaction-copy"><strong>{item.reason}</strong><span>{new Date(item.created_at).toLocaleString("pt-BR")}</span></div><b className={item.amount >= 0 ? "amount-positive" : "amount-negative"}>{item.amount > 0 ? "+" : ""}{item.amount}</b></div>)}</div> : <div className="empty-history">Nenhuma movimentação encontrada ainda.</div>}
          </section>
          <div className="account-actions"><Link href="/" className="account-create"><Sparkles size={16}/> Ir para o estúdio <ArrowUpRight size={15}/></Link><button onClick={signOut} className="account-logout"><LogOut size={15}/> Sair da conta</button></div>
        </>}
        <footer className="account-footer">© 2026 Novo AI Studio <span>Seu espaço criativo.</span></footer>
      </div>
    </main>
  );
}
