/**
 * Purpose:
 *   Tests generic purchasing Excel row mapping helper.
 *
 * Architecture:
 *   Purchasing domain unit test using node:test.
 *
 * Notes:
 *   Ensures empty rows are ignored and header index mapping works.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { mapRowsWithHeader } from "../domain/purchasing.mappers.ts";

test("maps data rows using header lookup", () => {
  const rows = [
    ["purchase_no", "amount"],
    ["EK-00001", 1200],
    ["EK-00002", 2400],
  ];
  const out = mapRowsWithHeader(rows, (row, idx) => ({
    no: String(row[idx("purchase_no")] || ""),
    amount: Number(row[idx("amount")] || 0),
  }));
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], { no: "EK-00001", amount: 1200 });
});

test("ignores empty lines", () => {
  const rows = [
    ["purchase_no", "amount"],
    ["", ""],
    ["EK-00003", 500],
  ];
  const out = mapRowsWithHeader(rows, (row, idx) => ({
    no: String(row[idx("purchase_no")] || ""),
  }));
  assert.equal(out.length, 1);
  assert.equal(out[0].no, "EK-00003");
});
