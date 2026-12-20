begin;

-- Keys are computer seat IDs. A missing key reserves that seat for a person.
-- NULL keeps the original seating rules for rooms created by older clients.
alter table public.wizard_rooms add column computers jsonb;

create function private.create_configured_wizard_room(p_display_name text, p_computers jsonb)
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
         'league-hybrid-ppo', 'league-hybrid-dqn', 'ensemble', 'opponent-adaptive'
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

create function public.create_configured_wizard_room(p_display_name text, p_computers jsonb)
returns table (room_id uuid, room_code text, seat_id text)
language sql security invoker set search_path = ''
as $$
  select * from private.create_configured_wizard_room(p_display_name, p_computers);
$$;

revoke all on function private.create_configured_wizard_room(text, jsonb) from public, anon;
revoke all on function public.create_configured_wizard_room(text, jsonb) from public, anon;
grant execute on function private.create_configured_wizard_room(text, jsonb) to authenticated;
grant execute on function public.create_configured_wizard_room(text, jsonb) to authenticated;

create or replace function public.join_wizard_room(p_room_code text, p_display_name text)
returns table (room_id uuid, room_code text, seat_id text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_room public.wizard_rooms%rowtype;
  v_existing_seat text;
  v_seat text;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if char_length(btrim(p_display_name)) not between 1 and 20 then raise exception 'Display name must be 1 to 20 characters'; end if;

  select room.* into v_room
  from public.wizard_rooms room
  where room.room_code = upper(btrim(p_room_code))
  for update;

  if not found then raise exception 'Room not found'; end if;

  select member.seat_id into v_existing_seat
  from public.wizard_room_members member
  where member.room_id = v_room.id and member.user_id = v_user_id;
  if found then return query select v_room.id, v_room.room_code, v_existing_seat; return; end if;

  if v_room.status <> 'lobby' then raise exception 'Game already started'; end if;
  if (select count(*) from public.wizard_room_members member where member.room_id = v_room.id) >= v_room.human_seat_count then
    raise exception 'Room is full';
  end if;

  select candidate.seat into v_seat
  from unnest(array['ember', 'rowan', 'mira']) with ordinality as candidate(seat, position)
  where not (coalesce(v_room.computers, '{}'::jsonb) ? candidate.seat)
    and not exists (
      select 1 from public.wizard_room_members member
      where member.room_id = v_room.id and member.seat_id = candidate.seat
    )
  order by candidate.position
  limit 1;

  if v_seat is null then raise exception 'Room is full'; end if;
  insert into public.wizard_room_members (room_id, user_id, seat_id, display_name)
  values (v_room.id, v_user_id, v_seat, btrim(p_display_name));
  return query select v_room.id, v_room.room_code, v_seat;
end;
$$;

commit;
