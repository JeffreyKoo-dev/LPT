"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/common/Button";
import { Card, CardTitle, CardDescription } from "@/components/common/Card";
import { GuardScreen } from "@/components/common/GuardScreen";
import { InlineError } from "@/components/common/InlineError";
import { Heart } from "lucide-react";
import { TextField } from "@/components/form/TextField";
import { BirthDateField } from "@/components/form/BirthDateField";
import { BirthTimeField } from "@/components/form/BirthTimeField";
import { SegmentedControl } from "@/components/form/SegmentedControl";
import { Checkbox } from "@/components/form/Checkbox";
import { CompatibilityResultCard } from "@/components/result/CompatibilityResultCard";
import { PremiumUnlockCard } from "@/components/wallet/PremiumUnlockCard";
import { useGrowthSession } from "@/lib/useGrowthSession";
import { calculateSaju } from "@/lib/saju";
import { computeCompatibility, CompatibilityResult } from "@/lib/compatibility";
import { getFriendSajuChart } from "@/lib/compatAccess";
import { getVoucherCount, purchaseBundle, redeemVoucher } from "@/lib/compatibilityVoucher";
import { CalendarType } from "@/types/user";
import { PageHeading } from "@/components/common/PageHeading";

export default function CompatibilityPage() {
  const router = useRouter();
  const session = useGrowthSession();

  const [nicknameB, setNicknameB] = useState("");
  const [birthDateB, setBirthDateB] = useState("");
  const [birthTimeB, setBirthTimeB] = useState<string | null>(null);
  const [birthTimeUnknownB, setBirthTimeUnknownB] = useState(false);
  const [calendarTypeB, setCalendarTypeB] = useState<CalendarType>("solar");
  const [applyLocalMeanTimeB, setApplyLocalMeanTimeB] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompatibilityResult | null>(null);
  const [partnerChart, setPartnerChart] = useState<ReturnType<typeof calculateSaju> | null>(null);
  const [voucherCount, setVoucherCount] = useState(0);
  const [bundleStatus, setBundleStatus] = useState<"idle" | "buying">("idle");
  const [bundleError, setBundleError] = useState<string | null>(null);

  const [friendId, setFriendId] = useState<string | null>(null);
  const [friendLoading, setFriendLoading] = useState(false);

  useEffect(() => {
    getVoucherCount().then(setVoucherCount);
    const id = new URLSearchParams(window.location.search).get("friend");
    if (id) setFriendId(id);
  }, []);

  // 허용받은 친구라면 생년월일 입력 없이 저장된 사주 원국으로 바로 궁합을 계산한다.
  const sessionReport = session.report;
  useEffect(() => {
    if (!friendId || !sessionReport) return;
    let cancelled = false;
    setFriendLoading(true);
    getFriendSajuChart(friendId)
      .then((friend) => {
        if (cancelled) return;
        if (!friend) {
          setError("이 친구는 아직 궁합 보기를 허용하지 않았어요. 생년월일을 직접 입력해주세요.");
          setFriendId(null);
          return;
        }
        setNicknameB(friend.nickname);
        setResult(computeCompatibility(sessionReport.sajuChart, friend.chart, sessionReport.lptType.quadrant));
        setPartnerChart(friend.chart);
      })
      .catch(() => {
        if (cancelled) return;
        setError("친구 정보를 불러오지 못했어요. 생년월일을 직접 입력해주세요.");
        setFriendId(null);
      })
      .finally(() => {
        if (!cancelled) setFriendLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [friendId, sessionReport]);

  async function handleBuyBundle() {
    setBundleError(null);
    setBundleStatus("buying");
    try {
      const { vouchers } = await purchaseBundle();
      setVoucherCount(vouchers);
    } catch (err) {
      setBundleError(err instanceof Error ? err.message : "구매에 실패했어요.");
    } finally {
      setBundleStatus("idle");
    }
  }

  if (session.status === "loading") {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center text-sm text-muted">
        불러오는 중입니다…
      </div>
    );
  }

  if (friendLoading && !result) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center text-sm text-muted">
        친구와의 궁합을 계산하는 중입니다…
      </div>
    );
  }

  if (session.status === "missing-analysis" || !session.report) {
    return (
      <GuardScreen
        icon={Heart}
        title="먼저 내 결과가 필요해요"
        description="기본 정보 입력과 설문을 완료하면 지인과의 관계 적합도를 볼 수 있어요."
        actionLabel="시작하러 가기"
        onAction={() => router.push("/start")}
      />
    );
  }

  function handleCalculate() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateB)) {
      setError("상대방의 생년월일을 정확히 입력해주세요.");
      return;
    }
    setError(null);
    try {
      const chartB = calculateSaju({
        nickname: nicknameB || "상대방",
        birthDate: birthDateB,
        birthTime: birthTimeUnknownB ? null : birthTimeB,
        birthTimeUnknown: birthTimeUnknownB,
        calendarType: calendarTypeB,
        gender: "male", // 궁합 계산(오행 기반)에는 성별이 영향을 주지 않음
        applyLocalMeanTime: birthTimeUnknownB ? false : applyLocalMeanTimeB,
        consentToAnonymousStats: false, // 상대방 정보는 통계 저장 대상이 아님
        createdAt: "",
      });
      const compat = computeCompatibility(
        session.report!.sajuChart,
        chartB,
        session.report!.lptType.quadrant
      );
      setResult(compat);
      setPartnerChart(chartB);
    } catch {
      setError("입력하신 정보로 계산하지 못했어요. 날짜를 다시 확인해주세요.");
    }
  }

  return (
    <div className="mx-auto max-w-lg px-5 py-14">
      <div className="mb-6">
        <PageHeading
          label="관계 적합도"
          title="지인과의 궁합을 확인해보세요"
          description="상대방 정보는 이 계산에만 사용되며 저장되지 않습니다."
        />
      </div>

      {voucherCount > 0 && (
        <Card className="mb-4">
          <CardDescription>보유 궁합권 {voucherCount}개 — 심층 궁합 분석에 바로 쓸 수 있어요.</CardDescription>
        </Card>
      )}

      <Card className="mb-6">
        <CardTitle>심층 궁합 분석 3인 세트</CardTitle>
        <CardDescription className="mt-1">
          여러 명과의 궁합이 궁금하다면, 3건을 한 번에 저렴하게 준비해두세요.
        </CardDescription>
        <Button variant="secondary" className="mt-3 w-full" onClick={handleBuyBundle} disabled={bundleStatus === "buying"}>
          {bundleStatus === "buying" ? "구매 중…" : "3인 세트로 구매하기"}
        </Button>
        {bundleError && <InlineError>{bundleError}</InlineError>}
      </Card>

      {!result && (
        <Card>
          <div className="flex flex-col gap-6">
            <TextField
              label="상대방 닉네임"
              name="nicknameB"
              placeholder="예: 친구, 동료 이름"
              value={nicknameB}
              onChange={(e) => setNicknameB(e.target.value)}
            />

            <SegmentedControl<CalendarType>
              label="양력·음력"
              value={calendarTypeB}
              onChange={setCalendarTypeB}
              options={[
                { value: "solar", label: "양력" },
                { value: "lunar", label: "음력" },
              ]}
            />

            <BirthDateField
              label="생년월일"
              value={birthDateB}
              onChange={setBirthDateB}
              error={error ?? undefined}
            />

            <div>
              <BirthTimeField
                label="출생시간"
                value={birthTimeB}
                onChange={setBirthTimeB}
                disabled={birthTimeUnknownB}
                hint="모르면 아래 체크박스를 선택해주세요."
              />
              <div className="mt-2">
                <Checkbox
                  label="출생시간을 모릅니다"
                  checked={birthTimeUnknownB}
                  onChange={(e) => setBirthTimeUnknownB(e.target.checked)}
                />
              </div>
              {!birthTimeUnknownB && (
                <div className="mt-3">
                  <Checkbox
                    label="진태양시(정밀 시간) 보정 적용"
                    checked={applyLocalMeanTimeB}
                    onChange={(e) => setApplyLocalMeanTimeB(e.target.checked)}
                  />
                </div>
              )}
            </div>

            <Button size="lg" onClick={handleCalculate}>
              관계 적합도 계산하기
            </Button>
          </div>
        </Card>
      )}

      {result && (
        <>
          <CompatibilityResultCard
            nicknameA={session.nickname}
            nicknameB={nicknameB || "상대방"}
            result={result}
          />

          {partnerChart && (
            <PremiumUnlockCard
              key={voucherCount} // 궁합권 개수가 바뀌면(구매 등) 카드 상태를 다시 계산하도록 강제 리마운트
              productCode="compatibility_deep"
              title="심층 궁합 분석"
              teaser="두 분의 일간과 오행이 어떻게 상호작용하는지 조금 더 깊이 있게 풀어드려요."
              noCache
              customPurchase={
                voucherCount > 0
                  ? async () => {
                      const { redeemed } = await redeemVoucher();
                      if (!redeemed) throw new Error("궁합권이 부족해요.");
                      setVoucherCount((c) => c - 1);
                    }
                  : undefined
              }
              purchaseButtonLabel={voucherCount > 0 ? `보유 궁합권으로 열어보기 (${voucherCount}개 남음)` : undefined}
              buildContext={() => ({
                myChart: session.report!.sajuChart,
                partnerChart,
                existingResult: { score: result.score, headline: result.headline },
              })}
            />
          )}

          <Button
            variant="ghost"
            className="mt-6 w-full"
            onClick={() => {
              setResult(null);
              setPartnerChart(null);
              setError(null);
              setFriendId(null);
              setNicknameB("");
            }}
          >
            다른 사람과 다시 확인하기
          </Button>
        </>
      )}
    </div>
  );
}
