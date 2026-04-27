/**
 * Purpose:
 *   Starter workflow test template for modules.
 *
 * Architecture:
 *   Module test layer.
 *
 * Notes:
 *   Replace with module-specific workflow assertions.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { canTransitionExample } from "../domain/example.workflow";

test("example workflow allows draft to active", () => {
  assert.equal(canTransitionExample("draft", "active"), true);
});
