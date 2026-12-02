import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "fal-ai/kling-video/v2.6/pro/text-to-video";

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Faça login para continuar." }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const falKey = process.env.FAL_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !falKey || !serviceRoleKey) return NextResponse.json({ error: "Integração não configurada no servidor." }, { status: 503 });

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
    const statusResponse = await fetch(`https://queue.fal.run/${MODEL}/requests/${generation.provider_job_id}/status`, {
      headers: { Authorization: `Key ${falKey}` }, cache: "no-store", signal: AbortSignal.timeout(15000)
    });
    const statusData = await statusResponse.json();
    if (!statusResponse.ok) return NextResponse.json({ error: "Não foi possível consultar o processamento." }, { status: 502 });

    if (statusData.status === "COMPLETED") {
      if (statusData.error) {
        await admin.rpc("finish_video_generation", {
          p_generation_id: generation.id, p_user_id: authData.user.id, p_provider_job_id: generation.provider_job_id,
          p_output_url: null, p_error_message: String(statusData.error)
        });
        return NextResponse.json({ status: "failed", error: "A geração falhou. Os créditos foram devolvidos." });
      }
      const resultResponse = await fetch(`https://queue.fal.run/${MODEL}/requests/${generation.provider_job_id}`, {
        headers: { Authorization: `Key ${falKey}` }, cache: "no-store", signal: AbortSignal.timeout(15000)
      });
      const resultData = await resultResponse.json();
      const videoUrl = resultData.video?.url;
      if (!resultResponse.ok || typeof videoUrl !== "string") {
        await admin.rpc("finish_video_generation", {
          p_generation_id: generation.id, p_user_id: authData.user.id, p_provider_job_id: generation.provider_job_id,
          p_output_url: null, p_error_message: "O provedor concluiu sem retornar um arquivo de vídeo."
        });
        return NextResponse.json({ status: "failed", error: "O provedor não retornou o vídeo. Os créditos foram devolvidos." });
      }
      await admin.rpc("finish_video_generation", {
        p_generation_id: generation.id, p_user_id: authData.user.id, p_provider_job_id: generation.provider_job_id,
        p_output_url: videoUrl, p_error_message: null
      });
      return NextResponse.json({ status: "completed", videoUrl });
    }

    await admin.rpc("finish_video_generation", {
      p_generation_id: generation.id, p_user_id: authData.user.id, p_provider_job_id: generation.provider_job_id,
      p_output_url: null, p_error_message: null
    });
    return NextResponse.json({ status: statusData.status === "IN_PROGRESS" ? "processing" : "queued", queuePosition: statusData.queue_position ?? null });
  } catch {
    return NextResponse.json({ error: "Falha temporária ao consultar a geração." }, { status: 502 });
  }
}
