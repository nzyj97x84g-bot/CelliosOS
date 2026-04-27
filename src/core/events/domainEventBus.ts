/**
 * Purpose:
 *   Defines a small domain-event bus abstraction for decoupling module side effects.
 *
 * Architecture:
 *   Core events layer. Module services emit events through this API.
 *
 * Notes:
 *   Initial implementation is intentionally minimal and synchronous.
 */
import { appendDomainEvent } from "@/src/core/events/event.repository";
import type { DomainEvent, DomainEventHandler } from "@/src/core/events/event.types";

const handlers: DomainEventHandler[] = [];

export function subscribeDomainEvent(handler: DomainEventHandler): () => void {
  handlers.push(handler);
  return () => {
    const i = handlers.indexOf(handler);
    if (i >= 0) handlers.splice(i, 1);
  };
}

export async function emitDomainEvent(event: DomainEvent): Promise<void> {
  await appendDomainEvent(event);
  for (const handler of handlers) {
    await handler(event);
  }
}
