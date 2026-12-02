import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.json({ error: "Supabase não configurado no servidor." }, { status: 503 });

  const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData.user) return NextResponse.json({ error: "Sessão inválida. Entre novamente." }, { status: 401 });

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, credits, plan, created_at")
    .eq("id", userData.user.id)
    .single();

  if (error) return NextResponse.json({ error: "Perfil ainda não disponível. Confira a migração do banco de dados." }, { status: 503 });
  return NextResponse.json({ user: { id: userData.user.id, email: userData.user.email }, profile });
}
