import { seo } from "@/lib/seo";
import { ProsePage } from "@/components/prose-page";
import { site } from "@/lib/config";

export const metadata = seo("/refund-policy");

export default function RefundPage() {
  return (
    <ProsePage eyebrow="Policies" title="Refund policy" updated="21 December 2026">
      <p>The registration fee (per student, or per school for a school registration) is generally non-refundable. Payment does not reserve a seat.</p>
      <p>If the final slot sells out while you pay, contact us right away using the details below. We will review your payment and booking history for a possible refund.</p>
      <h2>When we refund</h2>
      <ul>
        <li>You paid twice for the same student (duplicate payment).</li>
        <li>You paid but could not register because of an error on our website.</li>
        <li>The competition is cancelled by us.</li>
      </ul>
      <h2>When we don&apos;t refund</h2>
      <ul>
        <li>The student missed their booked slot and did not take the exam within the exam window.</li>
        <li>The attempt was disqualified for unfair means.</li>
        <li>Problems with the participant&apos;s own device or internet.</li>
      </ul>
      <h2>How to request</h2>
      <p>
        Write to {site.contact.email} or WhatsApp {site.contact.phone} with the registration number (or school code) and UPI reference within 15 days of payment.
        Approved refunds are sent back to the same UPI account within 7 working days.
      </p>
    </ProsePage>
  );
}
