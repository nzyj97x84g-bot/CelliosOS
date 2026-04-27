/**
 * Purpose:
 *   Validates core permission behavior relevant for purchasing operations.
 *
 * Architecture:
 *   Purchasing test layer. Uses core permission API as black-box behavior checks.
 *
 * Notes:
 *   Permission sources currently depend on TS path aliases (`@/src`) which are not
 *   resolved by bare `node --test` in this repo. Keep this as an explicit placeholder
 *   until the test runner is switched to an alias-aware setup (e.g. Vitest).
 */
import test from "node:test";

test.skip("permission policy tests require alias-aware test runner", () => {});

