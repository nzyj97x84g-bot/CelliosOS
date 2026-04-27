/**
 * Purpose:
 *   Validates purchase request workflow transitions.
 *
 * Architecture:
 *   Purchasing domain unit test using node:test.
 *
 * Notes:
 *   Keeps transition rules stable while UI/server code is refactored.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  assertValidPurchaseRequestTransition,
  canTransitionPurchaseRequest,
  getAllowedPurchaseRequestTransitions,
} from "../domain/purchaseRequest.workflow.ts";

test("allows expected German transitions", () => {
  assert.equal(canTransitionPurchaseRequest("Entwurf", "eingereicht"), true);
  assert.equal(canTransitionPurchaseRequest("in Prüfung", "freigegeben"), true);
  assert.equal(canTransitionPurchaseRequest("freigegeben", "umgewandelt in Bestellung"), true);
});

test("blocks invalid transitions", () => {
  assert.equal(canTransitionPurchaseRequest("abgelehnt", "umgewandelt in Bestellung"), false);
  assert.throws(() => assertValidPurchaseRequestTransition("abgelehnt", "umgewandelt in Bestellung"));
});

test("returns empty list for unknown status", () => {
  assert.deepEqual(getAllowedPurchaseRequestTransitions("unknown-status"), []);
});
