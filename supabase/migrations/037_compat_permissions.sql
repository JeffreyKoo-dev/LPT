-- 궁합 허용 목록: "내가 허용한 친구"는 생년월일 입력 없이 나와의 궁합을 자동으로 볼 수 있다.
-- 기본값은 허용 없음(opt-in). 허용/해제는 내 계정 화면에서 한다.
-- 공유되는 것은 사주 원국(네 기둥·오행 분포)뿐이며, 생년월일시 원본은 서버에 없다.
-- Supabase SQL Editor에서 실행하세요.

create table if not exists compat_permissions (
  owner_id uuid not null references auth.users(id) on delete cascade,   -- 허용해 주는 사람(차트 주인)
  grantee_id uuid not null references auth.users(id) on delete cascade, -- 궁합을 볼 수 있게 되는 친구
  created_at timestamptz not null default now(),
  primary key (owner_id, grantee_id),
  check (owner_id <> grantee_id)
);

alter table compat_permissions enable row level security;

create policy "허용 관계 조회(주인/대상)" on compat_permissions
  for select using (auth.uid() = owner_id or auth.uid() = grantee_id);

-- 친구(수락 완료)인 사람에게만 허용할 수 있다
create policy "친구에게만 허용 추가" on compat_permissions
  for insert with check (
    auth.uid() = owner_id
    and exists (
      select 1 from friendships f
      where f.status = 'accepted'
        and ((f.requester_id = owner_id and f.addressee_id = grantee_id)
          or (f.addressee_id = owner_id and f.requester_id = grantee_id))
    )
  );

create policy "본인 허용만 삭제" on compat_permissions
  for delete using (auth.uid() = owner_id);

-- 허용받은 친구의 사주 원국을 가져온다. 허용+친구 관계가 모두 있을 때만 반환.
create or replace function get_friend_saju_chart(p_owner uuid)
returns table (nickname text, saju_chart jsonb)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  return query
    select up.nickname::text, up.analysis_report -> 'sajuChart'
    from compat_permissions cp
    join user_profiles up on up.user_id = cp.owner_id
    where cp.owner_id = p_owner
      and cp.grantee_id = auth.uid()
      and up.analysis_report -> 'sajuChart' is not null
      and exists (
        select 1 from friendships f
        where f.status = 'accepted'
          and ((f.requester_id = p_owner and f.addressee_id = auth.uid())
            or (f.addressee_id = p_owner and f.requester_id = auth.uid()))
      );
end;
$$;

revoke all on function get_friend_saju_chart(uuid) from public;
grant execute on function get_friend_saju_chart(uuid) to authenticated;
