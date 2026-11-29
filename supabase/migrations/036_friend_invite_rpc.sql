-- 친구 초대 수락 버그 수정
-- 원인: friendships의 select 정책이 "요청자/수락자 본인 행만"이라, 초대 링크를 받은 사람은
--       수락 전에 해당 행을 볼 수도(getPendingInvite), 갱신할 수도(update의 WHERE) 없었다.
--       그래서 수락이 0행 갱신으로 조용히 끝나 친구 목록에 반영되지 않았다.
-- 해결: 초대 코드로만 접근하는 security definer 함수 2개로 조회/수락을 처리한다.
-- Supabase SQL Editor에서 실행하세요.

create or replace function get_friend_invite(p_code text)
returns table (requester_nickname text, requester_type_id text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select coalesce(up.nickname, '친구')::text, up.lpt_type_id::text
    from friendships f
    left join user_profiles up on up.user_id = f.requester_id
    where f.invite_code = p_code
      and f.status = 'pending'
      and f.addressee_id is null
      and f.requester_id <> auth.uid();
end;
$$;

create or replace function accept_friend_invite(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_requester uuid;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;

  select id, requester_id into v_id, v_requester
  from friendships
  where invite_code = p_code and status = 'pending' and addressee_id is null
  for update;

  if v_id is null then return false; end if;
  if v_requester = auth.uid() then raise exception '본인이 만든 초대는 수락할 수 없습니다.'; end if;

  -- 이미 친구인 상대면 중복 관계를 만들지 않고 이 초대만 소진
  if exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = v_requester and addressee_id = auth.uid())
        or (requester_id = auth.uid() and addressee_id = v_requester))
  ) then
    delete from friendships where id = v_id;
    return true;
  end if;

  update friendships
  set addressee_id = auth.uid(), status = 'accepted', accepted_at = now()
  where id = v_id;
  return true;
end;
$$;

revoke all on function get_friend_invite(text) from public;
revoke all on function accept_friend_invite(text) from public;
grant execute on function get_friend_invite(text) to authenticated;
grant execute on function accept_friend_invite(text) to authenticated;
