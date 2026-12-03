-- Executar UMA vez no SQL Editor do Supabase (pode correr outra vez sem problema).
-- Novas ações do organizador: onze inicial, adicionar jogador, editar e apagar eventos.
-- Cada função só funciona com o link (token) do próprio jogo.

create or replace function organizer_set_lineup(p_token uuid, p_lineup jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid := _match_from_token(p_token); side text;
begin
  if mid is null then raise exception 'link inválido'; end if;
  foreach side in array array['home','away'] loop
    if jsonb_array_length(coalesce(p_lineup->side->'starters','[]'::jsonb)) > 11 then
      raise exception 'máximo de 11 titulares';
    end if;
    if jsonb_array_length(coalesce(p_lineup->side->'subs','[]'::jsonb)) > 7 then
      raise exception 'máximo de 7 suplentes';
    end if;
  end loop;
  update matches set lineup = p_lineup where id = mid and status <> 'finished';
end $$;

create or replace function organizer_add_player(p_token uuid, p_team uuid, p_name text, p_number int default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare mid uuid := _match_from_token(p_token); m matches%rowtype; new_id uuid;
begin
  if mid is null then raise exception 'link inválido'; end if;
  select * into m from matches where id = mid;
  if p_team is null or p_team not in (m.home_team, m.away_team) then raise exception 'equipa inválida'; end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'nome inválido'; end if;
  insert into players(team_id, name, number, role)
  values (p_team, trim(p_name), p_number, 'jogador') returning id into new_id;
  return new_id;
end $$;

create or replace function organizer_edit_event(
  p_token uuid, p_event uuid, p_player uuid, p_assist uuid, p_minute int
) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid := _match_from_token(p_token);
begin
  if mid is null then raise exception 'link inválido'; end if;
  update events
     set player_id = p_player,
         assist_id = case when type = 'goal' then p_assist else null end,
         minute = greatest(1, coalesce(p_minute, minute))
   where id = p_event and match_id = mid and not cancelled;
end $$;

-- Só cartões podem ser apagados; um golo errado anula-se (fica registado como anulado)
create or replace function organizer_delete_event(p_token uuid, p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid := _match_from_token(p_token);
begin
  if mid is null then raise exception 'link inválido'; end if;
  delete from events where id = p_event and match_id = mid and type in ('yellow','red');
end $$;

grant execute on function organizer_set_lineup(uuid, jsonb) to anon, authenticated;
grant execute on function organizer_add_player(uuid, uuid, text, int) to anon, authenticated;
grant execute on function organizer_edit_event(uuid, uuid, uuid, uuid, int) to anon, authenticated;
grant execute on function organizer_delete_event(uuid, uuid) to anon, authenticated;
