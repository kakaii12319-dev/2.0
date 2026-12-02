import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "agnes-video-2.5-flash";
const AGNES_URL = process.env.AGNES_BASE_URL || "https://apihub.agnes-ai.com";

async function finishGeneration(admin: SupabaseClient<any>, params: {
  p_generation_id: string;
  p_user_id: string;
  p_provider_job_id: string | null;
  p_output_url: string | null;
  p_error_message: string | null;
}) {
  const { error } = await admin.rpc("finish_video_generation", params);
  if (error) {
    console.error("[generation-status] finish_video_generation failed:", error.message);
    throw new Error(`Não foi possível finalizar a geração no banco: ${error.message}`);
  }
}

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const agnesKey = process.env.AGNES_API_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !agnesKey || !serviceRoleKey) {
    return NextResponse.json({ error: "Integração não configurada no servidor." }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const generationId = request.nextUrl.searchParams.get("id");
  if (!generationId) return NextResponse.json({ error: "Informe o ID da geração." }, { status: 400 });

  const { data: generation, error } = await supabase.from("generations")
    .select("id, status, provider_job_id, output_url, error_message, credits_charged")
    .eq("id", generationId).eq("user_id", authData.user.id).single();
  if (error || !generation) return NextResponse.json({ error: "Geração não encontrada." }, { status: 404 });

  if (generation.status === "completed" || generation.status === "failed") {
    return NextResponse.json({ status: generation.status, videoUrl: generation.output_url, error: generation.error_message });
  }
  if (!generation.provider_job_id) return NextResponse.json({ status: generation.status });

  try {
    const statusUrl = new URL(`${AGNES_URL}/agnesapi`);
    statusUrl.searchParams.set("video_id", generation.provider_job_id);
    statusUrl.searchParams.set("model_name", MODEL);
    const providerResponse = await fetch(statusUrl, {
      headers: { Authorization: `Bearer ${agnesKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(20000)
    });
    const responseText = await providerResponse.text();
    let providerData: any = {};
    try { providerData = responseText ? JSON.parse(responseText) : {}; }
    catch { providerData = { raw: responseText.slice(0, 1000) }; }

    if (!providerResponse.ok) {
      console.error("[generation-status] Agnes status request failed:", providerResponse.status, JSON.stringify(providerData).slice(0, 1200));
      return NextResponse.json({ error: "Não foi possível consultar o processamento.", details: `Agnes HTTP ${providerResponse.status}` }, { status: 502 });
    }

    const providerStatus = String(providerData.status || "").toLowerCase();
    if (providerStatus === "completed") {
      const videoUrl = providerData.url || providerData.video_url;
      if (typeof videoUrl !== "string" || !videoUrl) {
        await finishGeneration(admin, {
          p_generation_id: generation.id,
          p_user_id: authData.user.id,
          p_provider_job_id: generation.provider_job_id,
          p_output_url: null,
          p_error_message: "A Agnes AI concluiu sem retornar a URL do vídeo."
        });
        return NextResponse.json({ status: "failed", error: "O provedor não retornou o vídeo. Os créditos foram devolvidos." });
      }
      await finishGeneration(admin, {
        p_generation_id: generation.id,
        p_user_id: authData.user.id,
        p_provider_job_id: generation.provider_job_id,
        p_output_url: videoUrl,
        p_error_message: null
      });
      return NextResponse.json({ status: "completed", videoUrl });
    }

    if (providerStatus === "failed") {
      const providerError = providerData.error || providerData.message || "A geração falhou na Agnes AI.";
      const message = typeof providerError === "string" ? providerError : JSON.stringify(providerError);
      await finishGeneration(admin, {
        p_generation_id: generation.id,
        p_user_id: authData.user.id,
        p_provider_job_id: generation.provider_job_id,
        p_output_url: null,
        p_error_message: message.slice(0, 1000)
      });
      return NextResponse.json({ status: "failed", error: "A geração falhou. Os créditos foram devolvidos." });
    }

    return NextResponse.json({ status: "processing", progress: providerData.progress ?? null });
  } catch (error) {
    console.error("[generation-status] polling/finalization error:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Falha temporária ao consultar a geração."
    }, { status: 502 });
  }
}
