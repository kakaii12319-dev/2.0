-- Finalização segura de geração usando a sessão do próprio usuário.
-- Elimina a dependência de SUPABASE_SERVICE_ROLE_KEY para atualizar/estornar gerações.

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
  v_row public.generations%rowtype;
begin
  -- O usuário só pode finalizar gerações próprias.
  -- service_role continua autorizado para tarefas administrativas internas.
  if auth.uid() is distinct from p_user_id
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'NOT_ALLOWED_TO_FINISH_GENERATION';
  end if;

  if p_user_id is null then
    raise exception 'USER_REQUIRED';
  end if;

  select * into v_row
  from public.generations
  where id = p_generation_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'GENERATION_NOT_FOUND';
  end if;

  -- Idempotência: não estorna nem finaliza duas vezes.
  if v_row.status in ('failed', 'completed') then
    return;
  end if;

  if p_error_message is not null then
    if v_row.credits_charged > 0 then
      update public.profiles
      set credits = credits + v_row.credits_charged, updated_at = now()
      where id = p_user_id;

      insert into public.credit_transactions(user_id, amount, reason, reference_id)
      values (p_user_id, v_row.credits_charged, 'Estorno: falha na geração de vídeo', v_row.id);
    end if;

    update public.generations
    set status = 'failed',
        provider_job_id = coalesce(p_provider_job_id, provider_job_id),
        error_message = left(p_error_message, 1000),
        credits_charged = 0,
        updated_at = now()
    where id = v_row.id;

  elsif p_output_url is not null then
    update public.generations
    set status = 'completed',
        provider_job_id = coalesce(p_provider_job_id, provider_job_id),
        output_url = p_output_url,
        error_message = null,
        updated_at = now()
    where id = v_row.id;

  else
    update public.generations
    set status = 'processing',
        provider_job_id = coalesce(p_provider_job_id, provider_job_id),
        updated_at = now()
    where id = v_row.id;
  end if;
end;
$$;

revoke all on function public.finish_video_generation(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.finish_video_generation(uuid, uuid, text, text, text) to authenticated, service_role;
