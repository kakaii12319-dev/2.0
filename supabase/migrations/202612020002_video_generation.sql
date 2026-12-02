-- Integração inicial de geração de vídeo com fal.ai / Kling 2.6 Pro.
-- Execute no SQL Editor do Supabase depois de publicar esta migration.

create or replace function public.start_video_generation(
  p_prompt text,
  p_aspect_ratio text,
  p_duration_seconds integer,
  p_credits integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_generation_id uuid;
  v_balance integer;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_prompt is null or length(trim(p_prompt)) < 8 or length(p_prompt) > 2000 then
    raise exception 'PROMPT_INVALID';
  end if;
  if p_aspect_ratio not in ('16:9', '9:16', '1:1') then raise exception 'ASPECT_INVALID'; end if;
  if p_duration_seconds not in (5, 10) then raise exception 'DURATION_INVALID'; end if;
  if p_credits not in (10, 18) then raise exception 'CREDIT_AMOUNT_INVALID'; end if;

  update public.profiles
  set credits = credits - p_credits, updated_at = now()
  where id = v_user and credits >= p_credits
  returning credits into v_balance;

  if v_balance is null then raise exception 'INSUFFICIENT_CREDITS'; end if;

  insert into public.generations(user_id, mode, prompt, aspect_ratio, duration_seconds, status, provider, credits_charged)
  values (v_user, 'text', trim(p_prompt), p_aspect_ratio, p_duration_seconds, 'queued', 'fal-ai/kling-video/v2.6/pro/text-to-video', p_credits)
  returning id into v_generation_id;

  insert into public.credit_transactions(user_id, amount, reason, reference_id)
  values (v_user, -p_credits, 'Geração de vídeo (Kling 2.6 Pro)', v_generation_id);

  return jsonb_build_object('generation_id', v_generation_id, 'credits', v_balance);
end;
$$;

create or replace function public.finish_video_generation(
  p_generation_id uuid,
  p_user_id uuid,
  p_provider_job_id text,
  p_output_url text,
  p_error_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := p_user_id;
  v_row public.generations%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'SERVER_ONLY'; end if;
  if v_user is null then raise exception 'USER_REQUIRED'; end if;
  select * into v_row from public.generations
  where id = p_generation_id and user_id = v_user
  for update;

  if not found then raise exception 'GENERATION_NOT_FOUND'; end if;
  if v_row.status = 'failed' or v_row.status = 'completed' then return; end if;

  if p_error_message is not null then
    update public.profiles
    set credits = credits + v_row.credits_charged, updated_at = now()
    where id = v_user;

    insert into public.credit_transactions(user_id, amount, reason, reference_id)
    values (v_user, v_row.credits_charged, 'Estorno: falha na geração de vídeo', v_row.id);

    update public.generations
    set status = 'failed', provider_job_id = coalesce(p_provider_job_id, provider_job_id),
        error_message = left(p_error_message, 1000), credits_charged = 0, updated_at = now()
    where id = v_row.id;
  elsif p_output_url is not null then
    update public.generations
    set status = 'completed', provider_job_id = coalesce(p_provider_job_id, provider_job_id),
        output_url = p_output_url, error_message = null, updated_at = now()
    where id = v_row.id;
  else
    update public.generations
    set status = 'processing', provider_job_id = coalesce(p_provider_job_id, provider_job_id), updated_at = now()
    where id = v_row.id;
  end if;
end;
$$;

revoke all on function public.start_video_generation(text, text, integer, integer) from public;
revoke all on function public.finish_video_generation(uuid, uuid, text, text, text) from public, authenticated;
grant execute on function public.start_video_generation(text, text, integer, integer) to authenticated;
grant execute on function public.finish_video_generation(uuid, uuid, text, text, text) to service_role;
