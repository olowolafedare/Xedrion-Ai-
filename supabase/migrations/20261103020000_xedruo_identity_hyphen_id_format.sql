-- Issue new Xedruo identities as CC-########## while accepting legacy IDs.
-- Existing IDs are deliberately preserved; only newly issued IDs use the new format.

alter table public.xedruo_identity
  drop constraint if exists xedruo_identity_id_format,
  drop constraint if exists xedruo_identity_country_prefix;

alter table public.xedruo_identity
  add constraint xedruo_identity_id_format
    check (xedruo_id ~ '^(Xedruo [A-Z]{2} [0-9]{10}|[A-Z]{2}-[0-9]{10})$'),
  add constraint xedruo_identity_country_prefix
    check (
      (xedruo_id ~ '^Xedruo [A-Z]{2} [0-9]{10}$' and substring(xedruo_id from 8 for 2) = country_code::text)
      or
      (xedruo_id ~ '^[A-Z]{2}-[0-9]{10}$' and substring(xedruo_id from 1 for 2) = country_code::text)
    );

create or replace function private.ensure_xedruo_identity(p_country_code text)
returns table(
  xedruo_id text,
  country_code character,
  status text,
  kyc_status text,
  created boolean
)
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_country char(2) := upper(trim(p_country_code))::char(2);
  v_candidate text;
  v_inserted boolean := false;
  v_attempt integer := 0;
  v_row public.xedruo_identity%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'Select a valid two-letter country code' using errcode = '22023';
  end if;

  select * into v_row
  from public.xedruo_identity i
  where i.user_id = v_user_id;

  if found then
    return query select v_row.xedruo_id, v_row.country_code, v_row.status, v_row.kyc_status, false;
    return;
  end if;

  loop
    v_attempt := v_attempt + 1;
    -- Random UUID-derived decimal suffix; never use a sequential counter.
    v_candidate := v_country || '-' ||
      lpad((((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 15))::bit(60)::bigint
        % 9000000000) + 1000000000)::text), 10, '0');

    begin
      insert into public.xedruo_identity(user_id, xedruo_id, country_code)
      values (v_user_id, v_candidate, v_country)
      returning * into v_row;
      v_inserted := true;
      exit;
    exception when unique_violation then
      if exists (select 1 from public.xedruo_identity where user_id = v_user_id) then
        select * into v_row from public.xedruo_identity where user_id = v_user_id;
        exit;
      end if;
      if v_attempt >= 20 then
        raise exception 'Unable to allocate a unique Xedruo ID; retry later';
      end if;
    end;
  end loop;

  return query select v_row.xedruo_id, v_row.country_code, v_row.status, v_row.kyc_status, v_inserted;
end;
$function$;
