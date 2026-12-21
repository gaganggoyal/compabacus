import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BookingNextStep } from "@/components/booking-next-step";

test("payment alone prompts immediate booking with a final-day support path", () => {
  const open = renderToStaticMarkup(<BookingNextStep available />);
  assert.match(open, /Pick your exam slot now/);
  assert.match(open, /does not hold a seat/);
  assert.match(open, /href="\/dashboard\/slot"/);
  const closed = renderToStaticMarkup(<BookingNextStep available={false} />);
  assert.doesNotMatch(closed, /href="\/dashboard\/slot"/);
  for (const html of [open, closed]) {
    assert.match(html, /31 December/);
    assert.match(html, /mailto:hello@kudoscup.com/);
    assert.match(html, /registration number and UPI reference/);
    assert.match(html, /15 days/);
    assert.match(html, /href="\/refund-policy"/);
  }
  const booked = renderToStaticMarkup(<BookingNextStep available={false} booked />);
  assert.match(booked, /View your booked slot/);
  assert.doesNotMatch(booked, /No exam slots remain/);
  const school = renderToStaticMarkup(<BookingNextStep available school />);
  assert.match(school, /school code/);
  assert.match(school, /schools\/dashboard#booking/);
});
