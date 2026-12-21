import Link from "next/link";
import { site } from "@/lib/config";
import { btn } from "@/components/ui";

export function CheckoutHelp({ school = false }: { school?: boolean }) {
  return (
    <p className="mt-4 max-w-xl text-sm leading-relaxed">
      If the last slot sells out during checkout, including on 31 December, do not pay again. Email{" "}
      <a className="underline" href={`mailto:${site.contact.email}?subject=Slot%20sold%20out`}>
        {site.contact.email}
      </a>{" "}
      within 15 days of payment with your {school ? "school code" : "registration number"} and UPI reference (UTR) for help or a{" "}
      <Link className="underline" href="/refund-policy">
        refund review
      </Link>
      .
    </p>
  );
}

export function BookingNextStep({ available, booked, school = false }: { available: boolean; booked?: boolean; school?: boolean }) {
  return (
    <section role="status" className="mt-5 max-w-xl rounded-2xl bg-indigo-50 p-5 text-indigo-950">
      {booked ? (
        <Link className={btn("primary")} href="/dashboard">
          View your booked slot
        </Link>
      ) : (
        <>
          {available ? (
            <>
              <h2 className="font-display text-xl font-bold">{school ? "Book student slots now" : "Pick your exam slot now"}</h2>
              <p className="my-3">Payment does not hold a seat. Book immediately. You can book even if verification is pending.</p>
              <Link className={btn("primary")} href={school ? "/schools/dashboard#booking" : "/dashboard/slot"}>
                {school ? "Book exam slots" : "Book your exam slot"}
              </Link>
            </>
          ) : (
            <h2 className="font-display text-xl font-bold">No exam slots remain</h2>
          )}
          <CheckoutHelp school={school} />
        </>
      )}
    </section>
  );
}
