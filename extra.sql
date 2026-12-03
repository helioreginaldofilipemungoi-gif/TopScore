-- Executar UMA vez no SQL Editor (depois do esquema principal).
-- Permite ao organizador descobrir o jogo a partir do token do link.
create or replace function organizer_match(p_token uuid) returns uuid
language sql security definer set search_path = public as
$$ select match_id from match_tokens where token = p_token $$;

grant execute on function organizer_match(uuid) to anon, authenticated;
