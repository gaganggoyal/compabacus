import { BadgeCheck, CalendarClock, Gift, QrCode, School, Trophy } from "lucide-react";
import { seo } from "@/lib/seo";
import Link from "next/link";
import { RegisterForm } from "@/components/forms/register-form";
import { OfferCountdown } from "@/components/offer-countdown";
import { OfferBadge, PriceTag } from "@/components/pricing";
import { Card, Eyebrow } from "@/components/ui";
import { Suspense } from "react";
import { requestNow } from "@/lib/now";
import { resolveGrade } from "@/lib/practice";
import { nextAvailable, slotLabel } from "@/lib/slots";
import { bookedCounts, seatsClosed } from "@/lib/slots-server";
import { offerLive } from "@/lib/pricing";
import { pricingSnapshot } from "@/lib/pricing-cache";
import { checkInvite } from "@/lib/invites";

export const metadata = seo("/register");

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const price = await pricingSnapshot();
  return (
    <div className="container-x py-12 sm:py-16">
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <div>
          <Eyebrow>Registration · Step 1 of 3</Eyebrow>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Register your child</h1>
          <p className="mt-3 text-lg text-ink/60">
            Takes about 2 minutes. Already registered?{" "}
            <Link href="/login" className="font-semibold text-indigo-600 hover:underline">
              Log in
            </Link>
            .
          </p>
          <Card className="mt-8 p-6 sm:p-10">
            <Suspense fallback={<div className="min-h-screen" role="status">Checking seats…</div>}>
              <RegistrationGate searchParams={searchParams} />
            </Suspense>
          </Card>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-3xl bg-ink p-6 text-white">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Registration fee</p>
            <Suspense
              fallback={
                <>
                  <PriceTag plan="individual" offerLive={price.offerLive} dark className="mt-2" />
                  <OfferBadge plan="individual" offerLive={price.offerLive} dark className="mt-3" />
                  {price.offerLive && <OfferCountdown dark className="mt-3" label="Ends in" />}
                </>
              }
            >
              <SidebarFee searchParams={searchParams} offerLive={price.offerLive} />
            </Suspense>
            <ul className="mt-5 space-y-3.5 text-sm text-indigo-100/85">
              <li className="flex gap-3">
                <CalendarClock className="h-5 w-5 shrink-0 text-amber-300" /> One timed attempt in a one-hour slot you pick in December
              </li>
              <li className="flex gap-3">
                <Trophy className="h-5 w-5 shrink-0 text-amber-300" /> Ranking within your own class
              </li>
              <li className="flex gap-3">
                <BadgeCheck className="h-5 w-5 shrink-0 text-amber-300" /> QR-verified e-certificate
              </li>
              <li className="flex gap-3">
                <Gift className="h-5 w-5 shrink-0 text-amber-300" /> Surprise gift voucher for every class topper
              </li>
              <li className="flex gap-3">
                <QrCode className="h-5 w-5 shrink-0 text-amber-300" /> Pay with any UPI app on the next step
              </li>
            </ul>
          </div>
          <Link href="/schools" className="flex items-center gap-3 rounded-3xl bg-white p-5 ring-1 ring-ink/8 transition hover:ring-indigo-300">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
              <School className="h-5 w-5" />
            </span>
            <span className="text-sm">
              <b className="block">Registering a whole school?</b>
              <span className="text-ink/60">One fee for unlimited students →</span>
            </span>
          </Link>
          <p className="px-2 text-xs leading-relaxed text-ink/50">
            Registering more than one child? Complete this form once per child. Each gets their own Registration Number and payment.
          </p>
        </aside>
      </div>
    </div>
  );
}

/** The fee box: ₹0 when the page was opened from a usable free invite link. */
async function SidebarFee({ searchParams, offerLive: live }: Pick<PageProps<"/register">, "searchParams"> & { offerLive: boolean }) {
  const { invite } = await searchParams;
  const check = invite ? await checkInvite(invite, await requestNow()) : null;
  if (check?.ok)
    return (
      <>
        <p className="mt-2 font-display text-4xl font-extrabold">₹0</p>
        <p className="mt-3 inline-block rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-200">Free with your invite link</p>
      </>
    );
  return (
    <>
      <PriceTag plan="individual" offerLive={live} dark className="mt-2" />
      <OfferBadge plan="individual" offerLive={live} dark className="mt-3" />
      {live && <OfferCountdown dark className="mt-3" label="Ends in" />}
    </>
  );
}

async function RegistrationGate({ searchParams }: Pick<PageProps<"/register">, "searchParams">) {
  const now = await requestNow();
  const slot = nextAvailable(await bookedCounts(), now);
  const params = await searchParams;
  const grade = resolveGrade(params.class);
  const check = params.invite ? await checkInvite(params.invite, now) : null;
  return slot ? (
    <>
      {check?.ok ? (
        <div className="mb-6 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200" role="status">
          <p className="font-bold">Free registration · {check.invite.label}</p>
          <p className="mt-1">You will not be asked to pay. After registering, book your one-hour exam slot straight away.</p>
        </div>
      ) : (
        <>
          {check && (
            <p className="mb-4 rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-900 ring-1 ring-amber-200" role="alert">
              {check.reason}
            </p>
          )}
          <p className="mb-6 rounded-xl bg-indigo-50 p-4 text-sm font-bold">Next available slot · {slotLabel(slot)}. We check availability before payment. Payment does not hold a seat. Book your slot immediately after submitting your UPI reference.</p>
        </>
      )}
      <RegisterForm initialOffer={offerLive(now)} key={grade?.id} initialGrade={grade?.id} invite={check?.ok ? check.invite.code : undefined} />
    </>
  ) : (
    <p role="alert">{seatsClosed}</p>
  );
}
