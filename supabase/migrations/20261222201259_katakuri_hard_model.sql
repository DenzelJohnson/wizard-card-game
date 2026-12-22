-- Add Katakuri to the existing room validation without changing earlier model IDs.
do $$
declare
  body text := pg_get_functiondef('private.create_configured_wizard_room(text,jsonb)'::regprocedure);
  previous text := '''cell-3'', ''cell-2'', ''cell-1''';
begin
  if position('''cell-8''' in body) > 0 then return; end if;
  if position(previous in body) = 0 then
    raise exception 'Expected the Isagi and Komugi allowlist';
  end if;
  execute replace(body, previous, '''cell-8'', ' || previous);
end $$;
