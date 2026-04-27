/**
 * Purpose:
 *   Encapsulates valid purchase-request status transitions.
 *
 * Architecture:
 *   Purchasing domain workflow logic. Pure functions, no framework dependencies.
 *
 * Notes:
 *   Supports both canonical English statuses and current German UI statuses.
 */

const transitionMap: Record<string, string[]> = {
  draft: ["submitted"],
  submitted: ["in_review"],
  in_review: ["approved", "rejected"],
  approved: ["converted"],
  rejected: [],
  converted: [],

  Entwurf: ["eingereicht"],
  eingereicht: ["in Prüfung"],
  "in Prüfung": ["freigegeben", "abgelehnt"],
  freigegeben: ["umgewandelt in Bestellung"],
  abgelehnt: [],
  "umgewandelt in Bestellung": [],
};

export function getAllowedPurchaseRequestTransitions(status: string): string[] {
  return [...(transitionMap[status] || [])];
}

export function canTransitionPurchaseRequest(fromStatus: string, toStatus: string): boolean {
  return getAllowedPurchaseRequestTransitions(fromStatus).includes(toStatus);
}

export function assertValidPurchaseRequestTransition(fromStatus: string, toStatus: string): void {
  if (!canTransitionPurchaseRequest(fromStatus, toStatus)) {
    throw new Error(`Invalid purchase request transition: ${fromStatus} -> ${toStatus}`);
  }
}
