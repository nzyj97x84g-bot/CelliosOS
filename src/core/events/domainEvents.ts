/**
 * Purpose:
 *   Provides helper factories for commonly emitted domain events.
 *
 * Architecture:
 *   Core events helper layer. Called by module services.
 *
 * Notes:
 *   Helpers keep event payloads consistent across modules.
 */
import type { DomainEvent } from "@/src/core/events/event.types";

export function createDomainEvent<TPayload extends Record<string, unknown>>(
  type: DomainEvent["type"],
  payload: TPayload,
  actorId?: string
): DomainEvent<TPayload> {
  return {
    type,
    payload,
    actorId,
    at: new Date().toISOString(),
  };
}

