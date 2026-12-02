import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { SajuChart } from "@/types/saju";

async function requireUserId(): Promise<string> {
  const { data } = await getSupabaseClient().auth.getUser();
  if (!data.user) throw new Error("로그인이 필요합니다.");
  return data.user.id;
}

/** 내가 궁합 보기를 허용한 친구들의 userId */
export async function listMyCompatAllowed(): Promise<string[]> {
  if (!isSupabaseConfigured()) return [];
  const userId = await requireUserId();
  const { data, error } = await getSupabaseClient()
    .from("compat_permissions")
    .select("grantee_id")
    .eq("owner_id", userId);
  if (error) throw error;
  return (data ?? []).map((r: { grantee_id: string }) => r.grantee_id);
}

/** 나에게 궁합 보기를 허용해 준 친구들의 userId */
export async function listCompatAllowedToMe(): Promise<string[]> {
  if (!isSupabaseConfigured()) return [];
  const userId = await requireUserId();
  const { data, error } = await getSupabaseClient()
    .from("compat_permissions")
    .select("owner_id")
    .eq("grantee_id", userId);
  if (error) throw error;
  return (data ?? []).map((r: { owner_id: string }) => r.owner_id);
}

export async function allowCompat(friendUserId: string): Promise<void> {
  const userId = await requireUserId();
  const { error } = await getSupabaseClient()
    .from("compat_permissions")
    .insert({ owner_id: userId, grantee_id: friendUserId });
  if (error && error.code !== "23505") throw error; // 이미 허용된 경우는 무시
}

export async function revokeCompat(friendUserId: string): Promise<void> {
  const userId = await requireUserId();
  const { error } = await getSupabaseClient()
    .from("compat_permissions")
    .delete()
    .eq("owner_id", userId)
    .eq("grantee_id", friendUserId);
  if (error) throw error;
}

export interface FriendChart {
  nickname: string;
  chart: SajuChart;
}

/** 허용받은 친구의 사주 원국. 허용이 없으면 null. */
export async function getFriendSajuChart(ownerId: string): Promise<FriendChart | null> {
  const { data, error } = await getSupabaseClient().rpc("get_friend_saju_chart", { p_owner: ownerId });
  if (error) throw error;
  const row = (data as { nickname: string; saju_chart: SajuChart }[] | null)?.[0];
  if (!row?.saju_chart) return null;
  return { nickname: row.nickname || "친구", chart: row.saju_chart };
}
