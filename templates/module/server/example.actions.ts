/**
 * Purpose:
 *   Starter server actions template for module UI calls.
 *
 * Architecture:
 *   Server actions layer; delegates to services.
 *
 * Notes:
 *   Keep business logic out of actions.
 */
"use server";

export async function createExampleAction(input: unknown) {
  // const ctx = await getRequestContext();
  // return exampleService.createExample(input, ctx);
  return input;
}
