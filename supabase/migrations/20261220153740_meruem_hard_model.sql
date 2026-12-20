-- Preserve prior model IDs for current rooms and older clients.
create or replace function private.create_configured_wizard_room(p_display_name text, p_computers jsonb)
returns table (room_id uuid, room_code text, seat_id text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_room record;
  v_people text[];
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_computers) is distinct from 'object' then
    raise exception 'Invalid computer seats';
  end if;
  if exists (
    select 1 from jsonb_each_text(p_computers) as bot(seat, model)
    where bot.seat not in ('human', 'ember', 'rowan', 'mira')
       or bot.model is null or bot.model not in (
         'classic-easy', 'classic-medium', 'basic', 'intermediate', 'advanced',
         'statistical', 'stat-4', 'stat-64', 'stat-256', 'math', 'flat', 'ppo',
         'dqn', 'hybrid-ppo', 'hybrid-dqn', 'league-ppo', 'league-dqn',
         'league-hybrid-ppo', 'league-hybrid-dqn', 'ensemble', 'opponent-adaptive',
         'zero-2', 'roles-b', 'roles-t', 'move-selector', 'roles-tb',
         'cell-1', 'darwin-2', 'amazo-2', 'council-t', 'council-b'
       )
  ) then raise exception 'Invalid computer seats'; end if;

  v_people := array(
    select seat from unnest(array['human', 'ember', 'rowan', 'mira']) with ordinality as s(seat, pos)
    where not (p_computers ? seat) order by pos
  );
  if cardinality(v_people) < 2 then raise exception 'At least two people are required'; end if;

  -- Reuse identity checks, host limits, code generation and cleanup atomically.
  select * into strict v_room
  from public.create_wizard_room(p_display_name, 'easy', cardinality(v_people));
  update public.wizard_rooms set computers = p_computers where id = v_room.room_id;
  update public.wizard_room_members m set seat_id = v_people[1]
  where m.room_id = v_room.room_id and m.user_id = auth.uid();
  return query select v_room.room_id, v_room.room_code, v_people[1];
end;
$$;
