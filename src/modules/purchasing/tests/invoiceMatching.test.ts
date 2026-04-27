/**
 * Purpose:
 *   Tests invoice matching and deviation calculation.
 *
 * Architecture:
 *   Purchasing domain unit test using node:test.
 *
 * Notes:
 *   Keeps tolerance behavior explicit and regression-safe.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { calculateInvoiceDeviation, getInvoiceMatchStatus } from "../domain/invoiceMatching.ts";

test("calculates positive and negative deviation", () => {
  assert.equal(calculateInvoiceDeviation(100, 120), 20);
  assert.equal(calculateInvoiceDeviation(100, 90), -10);
});

test("returns ok within tolerance", () => {
  assert.equal(getInvoiceMatchStatus(100, 100.005, 0.01), "ok");
});

test("returns deviation outside tolerance", () => {
  assert.equal(getInvoiceMatchStatus(100, 100.02, 0.01), "deviation");
});

test("returns unchecked when data is missing", () => {
  assert.equal(getInvoiceMatchStatus(undefined, 100), "unchecked");
  assert.equal(getInvoiceMatchStatus(100, undefined), "unchecked");
});
