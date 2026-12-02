import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "agnes-video-2.5-flash";
const AGNES_URL = process.env.AGNES_BASE_URL || "https://apihub.agnes-ai.com";

function providerError(data: any, status: number) {
  const detail = data?.message || data?.error?.message || data?.error || data?.detail || data?.code;
  const text = typeof detail === "string" ? detail : JSON.stringify(detail ?? data);
  return `Agnes HTTP ${status}: ${(text || "Resposta sem mensagem").slice(0, 1200)}`;
}

async function finishGeneration(
  admin: SupabaseClient<any>,
  params: {
    p_generation_id: string;
    p_user_id: string;
    p_provider_job_id: string | null;
    p_output_url: string | null;
    p_error_message: string | null;
  }
) {
  const { error } = await admin.rpc("finish_video_generation", params);
  if (error) {
    console.error("[generation] finish_video_generation failed:", error.message);
    throw new Error(`Não foi possível atualizar a geração no banco: ${error.message}`);
  }
}

export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Faça login para gerar um vídeo." }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const agnesKey = process.env.AGNES_API_KEY;
  if (!supabaseUrl || !anonKey) return NextResponse.json({ error: "Supabase não está configurado no servidor." }, { status: 503 });
  if (!agnesKey) return NextResponse.json({ error: "Configure AGNES_API_KEY nas variáveis do Render." }, { status: 503 });

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401 });

  let body: { prompt?: string; aspectRatio?: string; duration?: number };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const aspectRatio = body.aspectRatio || "16:9";
  const duration = Number(body.duration || 5);
  if (prompt.length < 8 || prompt.length > 2000) return NextResponse.json({ error: "A descrição deve ter entre 8 e 2.000 caracteres." }, { status: 400 });
  // Agnes Video 2.5 Flash accepts 4–12 seconds and 720P only.
  if (!["16:9", "9:16", "1:1"].includes(aspectRatio) || ![5, 10].includes(duration)) {
    return NextResponse.json({ error: "Formato ou duração não suportados pela configuração atual." }, { status: 400 });
  }

  const credits = duration === 5 ? 10 : 18;
  const { data: reservation, error: reserveError } = await supabase.rpc("start_video_generation", {
    p_prompt: prompt, p_aspect_ratio: aspectRatio, p_duration_seconds: duration, p_credits: credits
  });
  if (reserveError) {
    const insufficient = reserveError.message.includes("INSUFFICIENT_CREDITS");
    return NextResponse.json({ error: insufficient ? "Créditos insuficientes para esta geração." : "Não foi possível reservar os créditos.", details: reserveError.message }, { status: insufficient ? 402 : 500 });
  }

  const generationId = reservation.generation_id as string;

  try {
    let providerResponse: Response | null = null;
    let providerData: any = {};
    let videoId: string | undefined;
    let responseText = "";

    // A fila cheia da Agnes é uma recusa antes da criação do job (sem video_id).
    // Repetir somente esse caso, com backoff, evita novas cobranças e dá tempo à fila.
    for (let attempt = 1; attempt <= 3; attempt++) {
      providerResponse = await fetch(`${AGNES_URL}/v1/videos`, {
        method: "POST",
        headers: { Authorization: `Bearer ${agnesKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODEL,
          prompt,
          mode: "text",
          seconds: String(duration),
          size: "720P",
          aspect_ratio: aspectRatio,
          n: 1
        }),
        signal: AbortSignal.timeout(30000)
      });

      responseText = await providerResponse.text();
      try { providerData = responseText ? JSON.parse(responseText) : {}; }
      catch { providerData = { raw: responseText.slice(0, 1200) }; }

      videoId = providerData.video_id || providerData.id;
      if (providerResponse.ok && videoId) break;

      const queueIsFull = providerResponse.status === 503 && providerData?.code === "video_queue_full";
      if (!queueIsFull || attempt === 3) break;

      const waitMs = attempt * 30000; // 30s, depois 60s
      console.warn(`[generation] Agnes queue full; retry ${attempt + 1}/3 in ${waitMs / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    if (!providerResponse || !providerResponse.ok || !videoId) {
      const detail = providerError(providerData, providerResponse?.status ?? 502);
      console.error("[generation] Agnes rejected request:", {
        generationId,
        httpStatus: providerResponse?.status ?? 502,
        response: JSON.stringify(providerData).slice(0, 1500)
      });
      try {
        await finishGeneration(supabase, {
          p_generation_id: generationId, p_user_id: authData.user.id, p_provider_job_id: null,
          p_output_url: null, p_error_message: detail
        });
      } catch (refundError) {
        return NextResponse.json({
          error: "A Agnes recusou a geração e o banco não confirmou o estorno. Não tente novamente; contate o suporte.",
          providerDetails: detail,
          databaseDetails: refundError instanceof Error ? refundError.message : "Falha desconhecida no estorno."
        }, { status: 500 });
      }
      return NextResponse.json({
        error: "A Agnes AI não aceitou a geração. Os créditos foram devolvidos.",
        details: detail,
        generationId
      }, { status: 502 });
    }

    await finishGeneration(supabase, {
      p_generation_id: generationId, p_user_id: authData.user.id, p_provider_job_id: String(videoId),
      p_output_url: null, p_error_message: null
    });
    return NextResponse.json({ generationId, requestId: String(videoId), creditsCharged: credits, balance: reservation.credits, status: "queued" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha de conexão com a Agnes AI.";
    try {
      await finishGeneration(supabase, {
        p_generation_id: generationId, p_user_id: authData.user.id, p_provider_job_id: null,
        p_output_url: null, p_error_message: message
      });
    } catch (refundError) {
      return NextResponse.json({
        error: "Falha ao iniciar a geração e o banco não confirmou o estorno. Não tente novamente; contate o suporte.",
        details: refundError instanceof Error ? refundError.message : "Falha desconhecida no estorno."
      }, { status: 500 });
    }
    return NextResponse.json({ error: "Não foi possível iniciar a geração. Os créditos foram devolvidos.", details: message }, { status: 502 });
  }
}
