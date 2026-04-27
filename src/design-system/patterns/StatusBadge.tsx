/**
 * Purpose:
 *   Maps domain-neutral status labels to consistent badge tones.
 *
 * Architecture:
 *   Design-system pattern layer. Global reusable status primitive.
 *
 * Notes:
 *   Always shows text label so status is not color-only.
 */
import { Badge } from "@/src/design-system/components/Badge";

type StatusBadgeProps = {
  status?: string;
};

function toneFromStatus(raw: string) {
  const s = raw.toLowerCase();
  if (["abgelehnt", "gesperrt", "fehler", "überfällig", "ueberfaellig"].includes(s)) return "danger";
  if (["in prüfung", "in pruefung", "warnung", "offen", "entwurf", "inaktiv", "abweichung"].includes(s)) return "warning";
  if (["freigegeben", "aktiv", "ok", "erledigt", "umgewandelt", "umgewandelt in bestellung"].includes(s)) return "success";
  if (["eingereicht", "in bearbeitung"].includes(s)) return "info";
  return "neutral";
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const label = status && String(status).trim().length > 0 ? String(status) : "Unbekannt";
  return <Badge tone={toneFromStatus(label)}>{label}</Badge>;
}
