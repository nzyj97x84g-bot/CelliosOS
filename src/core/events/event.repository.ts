/**
 * Purpose:
 *   Provides a persistence abstraction for emitted domain events.
 *
 * Architecture:
 *   Core events infrastructure layer. Used by event bus implementation.
 *
 * Notes:
 *   Current implementation is in-memory for transition phase and can later be
 *   replaced by database or queue-backed persistence without API changes.
 */
import type { DomainEvent } from "@/src/core/events/event.types";

const inMemoryDomainEvents: DomainEvent[] = [];

export async function appendDomainEvent(event: DomainEvent): Promise<void> {
  inMemoryDomainEvents.push(event);
}

export async function listDomainEvents(limit = 200): Promise<DomainEvent[]> {
  if (limit <= 0) return [];
  return inMemoryDomainEvents.slice(-limit);
}

