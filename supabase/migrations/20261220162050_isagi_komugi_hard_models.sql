-- Extend the private room allowlist without changing auth, grants or seating.
do $$
declare
  body text := pg_get_functiondef('private.create_configured_wizard_room(text,jsonb)'::regprocedure);
begin
  if position('''cell-3'', ''cell-2'', ''cell-1''' in body) > 0 then return; end if;
  if position('''cell-1'', ''darwin-2''' in body) = 0 then
    raise exception 'Expected the Meruem allowlist';
  end if;
  execute replace(body, '''cell-1'', ''darwin-2''', '''cell-3'', ''cell-2'', ''cell-1'', ''darwin-2''');
end $$;
