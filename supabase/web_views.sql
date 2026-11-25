-- =========================================================
-- Beardy Cricket website – Supabase objects
--
-- Run in: Supabase Dashboard → SQL Editor → New query
--
-- Real scorer schema (all match data lives in live_scores):
--   live_scores(match_id text pk, updated_at timestamptz, payload jsonb)
--   payload.status        'finished' for completed matches
--   payload.pairs[]       {players:[], total:int, bat:int, bowl:int, balls_faced:int, ...}
--   payload.history[]     {facing, bowling, batPair, bowlPair, type, run, ...}
--   match_signups(match_date date, venue_code text, product_name text, quantity int, ...)
--   player_access(player_name text, email text, ...)
--
-- Name corrections match the scorer app's NAME_CORRECTIONS constant.
-- =========================================================


-- ---------------------------------------------------------
-- 1. Sessions
--    The sessions table already exists in the scorer
--    (originally just held session_note per venue+date).
--    Run sessions_migrate.sql FIRST to extend it with the
--    new columns (starts_at, code, price_pence, etc.).
--    The "Add a Term" tool in admin.html creates the rows.
-- ---------------------------------------------------------


-- ---------------------------------------------------------
-- 2. Upcoming sessions + spaces left
--
--    Bookings come from match_signups, which is populated by
--    the sumup-webhook Edge Function (already live).
--    Each booking row has product_name starting with the
--    session code, e.g. "TD012 - Friday 9th October...".
--    We match on split_part(product_name,' ',1) = sessions.code.
--
--    Refunds: match_signups only contains PAID orders (the
--    webhook filters for SUCCESSFUL status). Add a status
--    column to match_signups when refund rows are added.
-- ---------------------------------------------------------
create or replace view public.web_upcoming_sessions as
select
  s.id,
  s.code,
  s.venue_key,
  s.starts_at,
  s.ends_at,
  s.price_pence,
  s.capacity,
  s.sumup_product_name,
  s.sumup_url,
  coalesce(b.booked, 0)                                           as booked,
  greatest(s.capacity - coalesce(b.booked, 0), 0)                 as spaces_left,
  case
    when s.status = 'open' and coalesce(b.booked, 0) >= s.capacity
    then 'full'
    else s.status
  end                                                             as status
from public.sessions s
left join (
  -- Sum bookings per session code.
  -- split_part(product_name,' ',1) extracts the code prefix, e.g. 'TD012'.
  select
    split_part(product_name, ' ', 1) as session_code,
    sum(quantity)::int                as booked
  from public.match_signups
  group by split_part(product_name, ' ', 1)
) b on b.session_code = s.code
where s.starts_at >= now() - interval '1 hour'
  and s.status <> 'cancelled';


-- ---------------------------------------------------------
-- 3. Stats views
--
--    All match data is in live_scores.payload (JSONB).
--    Venue is derived from match_signups via match date.
--    Games run on specific days (Wed=WM, Fri=TD, Thu=KN)
--    so a date uniquely identifies the venue in practice.
--
--    Name corrections mirror the scorer app:
--      Domi → Dom, Jural → Jarell, Nero → Niro,
--      Noble Sekar → Noble
--
--    Excluded matches:
--      - match_id LIKE 'beardy-test-%' (test/demo games)
--      - match_id = 'beardy-import-test' (connection test row)
--      - updated_at::date = '2026-04-30' (30 April, unreliable data)
--    To exclude future unreliable matches, add their dates
--    to the NOT IN list in web_valid_matches below, or ask
--    Claude Code to add a payload.excluded flag to live_scores.
--
--    Privacy: player names are formatted as "First L" (first
--    name + last initial) where a name contains a space.
--    TODO: add show_on_website boolean (default true) to
--    player_access, then join here to honour opt-outs.
--    That ALTER TABLE requires scorer-app approval first.
-- ---------------------------------------------------------

-- helper view: all valid, finished, non-excluded matches
create or replace view public.web_valid_matches as
select
  ls.match_id                                                     as id,
  ls.updated_at::date                                             as played_on,
  -- Venue from match_signups (one signup per session date in practice).
  -- DISTINCT ON + ORDER BY date,code gives a deterministic result if ever
  -- two venues share a date.
  case mv.venue_code
    when 'WM' then 'wimbledon'
    when 'TD' then 'thames_ditton'
    when 'KN' then 'kingston'
    when 'SU' then 'sunbury'
    when 'NM' then 'new_malden'
    else lower(mv.venue_code)
  end                                                             as venue_key
from public.live_scores ls
left join lateral (
  select venue_code
  from public.match_signups
  where match_date = ls.updated_at::date
  order by venue_code
  limit 1
) mv on true
where ls.payload->>'status' = 'finished'
  and ls.payload ? 'history'
  and jsonb_array_length(ls.payload->'history') > 0
  and ls.match_id not like 'beardy-test-%'
  and ls.match_id <> 'beardy-import-test'
  and ls.updated_at::date not in ('2026-04-30');


-- 3a. Leaderboard – 1st/2nd/3rd place finishes in the last 10 matches
--     Accounts for super overs: SO winner is ranked 1st even if their total
--     was lower. Mirrors the logic in scorer stats.html (playerRank / matchWinner).
--     Output: player_name, first_places, second_places, third_places, matches_played
create or replace view public.web_golden_beards_last10 as
with

last10 as (
  select id as match_id
  from (
    select id, played_on
    from public.web_valid_matches
    order by played_on desc, id desc
    limit 10
  ) sub
),

-- Determine SO winner pair index (0-based) for each match.
-- Mirrors stats.html: primary = superover_winner colour; fallback = game_state SO data;
-- manual override for beardy-r7xads (Green=47, Grey=47 tie, grey won SO).
so_winner as (
  select
    ls.match_id,
    coalesce(
      -- Manual override
      case when ls.match_id = 'beardy-r7xads' then
        coalesce(
          (select (pe.ordinality - 1)::int
           from jsonb_array_elements(ls.payload->'pairs') with ordinality as pe
           where pe.value->>'color' = 'grey' limit 1),
          4
        )
      end,
      -- Primary: payload.superover_winner colour → pairs[i].color
      case when nullif(trim(ls.payload->>'superover_winner'), '') is not null then
        (select (pe.ordinality - 1)::int
         from jsonb_array_elements(ls.payload->'pairs') with ordinality as pe
         where pe.value->>'color' = ls.payload->>'superover_winner'
         limit 1)
      end,
      -- Fallback: game_state.soPairs + soScores / soBoundaries
      case when jsonb_typeof(ls.payload->'game_state'->'soPairs') = 'array'
              and jsonb_array_length(ls.payload->'game_state'->'soPairs') >= 2
           then
        case
          when (ls.payload#>>'{game_state,soScores,0}')::int
               > (ls.payload#>>'{game_state,soScores,1}')::int
            then (ls.payload#>>'{game_state,soPairs,0}')::int
          when (ls.payload#>>'{game_state,soScores,1}')::int
               > (ls.payload#>>'{game_state,soScores,0}')::int
            then (ls.payload#>>'{game_state,soPairs,1}')::int
          when (ls.payload#>>'{game_state,soBoundaries,0}')::int
               > (ls.payload#>>'{game_state,soBoundaries,1}')::int
            then (ls.payload#>>'{game_state,soPairs,0}')::int
          when (ls.payload#>>'{game_state,soBoundaries,1}')::int
               > (ls.payload#>>'{game_state,soBoundaries,0}')::int
            then (ls.payload#>>'{game_state,soPairs,1}')::int
          else null
        end
      end
    ) as so_winner_idx
  from public.live_scores ls
  where ls.match_id in (select match_id from last10)
),

-- All pairs for the last 10 matches with their total and 0-based index
all_pairs as (
  select
    l.match_id,
    (pair_elem.ordinality - 1)::int  as pair_idx,
    (pair_elem.value->>'total')::int as total,
    pair_elem.value                  as pair_data
  from last10 l
  join public.live_scores ls on ls.match_id = l.match_id
  cross join jsonb_array_elements(ls.payload->'pairs')
    with ordinality as pair_elem
  where (pair_elem.value->>'total') is not null
),

-- Rank pairs within each match.
-- SO winner sorts first; remaining pairs rank by total desc, pair_idx as tiebreak.
ranked_pairs as (
  select
    ap.match_id,
    ap.pair_idx,
    ap.pair_data,
    row_number() over (
      partition by ap.match_id
      order by
        case when sw.so_winner_idx = ap.pair_idx then 0 else 1 end,
        ap.total desc,
        ap.pair_idx asc
    )::int as pair_rank
  from all_pairs ap
  left join so_winner sw on sw.match_id = ap.match_id
),

-- Expand pairs to individual players with name correction
pair_players as (
  select
    rp.match_id,
    rp.pair_rank,
    case trim(pname.value)
      when 'Domi'        then 'Dom'
      when 'Jural'       then 'Jarell'
      when 'Nero'        then 'Niro'
      when 'Noble Sekar' then 'Noble'
      else trim(pname.value)
    end                                                           as player_name
  from ranked_pairs rp
  cross join jsonb_array_elements_text(rp.pair_data->'players')  as pname
  where trim(pname.value) <> ''
),

-- All distinct players across the last 10 matches
all_players as (
  select distinct player_name from pair_players
),

-- Count finish positions per player
position_counts as (
  select
    player_name,
    count(*) filter (where pair_rank = 1)::int as first_places,
    count(*) filter (where pair_rank = 2)::int as second_places,
    count(*) filter (where pair_rank = 3)::int as third_places
  from pair_players
  group by player_name
),

-- Matches played per player
appearances as (
  select player_name, count(distinct match_id)::int as matches_played
  from pair_players
  group by player_name
)

select
  -- Format as "First L" for names with a space (privacy)
  case when position(' ' in ap.player_name) > 0
    then split_part(ap.player_name, ' ', 1)
      || ' ' || left(split_part(ap.player_name, ' ', 2), 1)
    else ap.player_name
  end                                                             as player_name,
  coalesce(pc.first_places,  0)                                   as first_places,
  coalesce(pc.second_places, 0)                                   as second_places,
  coalesce(pc.third_places,  0)                                   as third_places,
  coalesce(a.matches_played, 0)                                   as matches_played
from all_players ap
left join position_counts pc on pc.player_name = ap.player_name
left join appearances     a  on a.player_name  = ap.player_name
order by first_places desc, second_places desc, third_places desc;


-- 3b. Top 3 pairs for each of the last 5 matches
--     Output: match_id, match_date, venue_key, position (1-3),
--             pair_name, net_score, overs
create or replace view public.web_top_pairs_last5 as
with

last5 as (
  select id as match_id, played_on, venue_key
  from (
    select id, played_on, venue_key
    from public.web_valid_matches
    order by played_on desc, id desc
    limit 5
  ) sub
),

-- All pairs for the last 5 matches
match_pairs as (
  select
    l.match_id,
    l.played_on                                                   as match_date,
    l.venue_key,
    pair_elem.ordinality::int                                     as pair_ord,
    (pair_elem.value->>'total')::int                              as net_score,
    -- overs = complete overs batted (balls_faced ÷ 6)
    coalesce((pair_elem.value->>'balls_faced')::int / 6, 0)       as overs,
    -- Build corrected pair name: "PlayerA & PlayerB"
    (
      select string_agg(
        case trim(pn.value)
          when 'Domi'        then 'Dom'
          when 'Jural'       then 'Jarell'
          when 'Nero'        then 'Niro'
          when 'Noble Sekar' then 'Noble'
          else trim(pn.value)
        end,
        ' & ' order by pn.ordinality
      )
      from jsonb_array_elements_text(pair_elem.value->'players')
        with ordinality as pn
      where trim(pn.value) <> ''
    )                                                             as pair_name_raw
  from last5 l
  join public.live_scores ls on ls.match_id = l.match_id
  cross join jsonb_array_elements(ls.payload->'pairs')
    with ordinality as pair_elem
  where (pair_elem.value->>'total') is not null
),

-- Rank pairs within each match by net_score descending
ranked as (
  select
    match_id,
    match_date,
    venue_key,
    net_score,
    overs,
    -- Format pair name: "First L" for each player if they have a surname
    (
      select string_agg(
        case when position(' ' in part) > 0
          then split_part(part, ' ', 1)
            || ' ' || left(split_part(part, ' ', 2), 1)
          else part
        end,
        ' & ' order by idx
      )
      from unnest(string_to_array(pair_name_raw, ' & '))
        with ordinality as t(part, idx)
    )                                                             as pair_name,
    row_number() over (
      partition by match_id
      order by net_score desc, pair_ord asc   -- pair_ord breaks ties deterministically
    )                                                             as position
  from match_pairs
)

select
  match_id,
  match_date,
  venue_key,
  position::int,
  pair_name,
  net_score,
  overs
from ranked
where position <= 3
order by match_date desc, position asc;


-- ---------------------------------------------------------
-- 4. Security
--    The website uses the public anon key.
--    Anon may read ONLY the web_* views.
--
--    Note: live_scores and match_signups currently allow anon
--    reads (required by the scorer app). The web_* views do
--    not expose emails or personal data, but someone with the
--    anon key can still query match_signups directly and read
--    email addresses. Address this in Task 5 (key rotation or
--    separate anon role for the website vs scorer).
-- ---------------------------------------------------------
grant select on public.web_upcoming_sessions     to anon;
grant select on public.web_valid_matches         to anon;
grant select on public.web_golden_beards_last10  to anon;
grant select on public.web_top_pairs_last5       to anon;
-- Base tables (live_scores, match_signups, sessions) already grant anon
-- via their own policies; no additional grants needed here.
-- player_access does NOT grant anon read – emails stay protected.
