// Risk assessment. Rather than a black-box ML score, this combines concrete,
// explainable signals so an analyst can see *why* a score was assigned:
//   - the real CVSS score of any CVE mentioned (looked up live from our own
//     cve_records table — genuine data, not a guess)
//   - how many IOCs were found (more concrete indicators = more confidence
//     it's a real, actionable incident rather than a vague report)
//   - which MITRE tactics were matched, weighted by how late-stage /
//     damaging they are (Impact, Exfiltration, Lateral Movement weigh more
//     than Discovery or Reconnaissance)

import type { EntityExtractionResult } from "./entities";
import type { MitreTechnique } from "./mitre";

export type RiskLevel = "Critical" | "High" | "Medium" | "Low";

export interface RiskFactor {
  label: string;
  points: number;
}

export interface RiskAssessment {
  score: number; // 0-100
  riskLevel: RiskLevel;
  impact: RiskLevel;
  likelihood: RiskLevel;
  factors: RiskFactor[];
}

// Higher = more severe if observed.
const TACTIC_WEIGHT: Record<string, number> = {
  Impact: 18,
  Exfiltration: 16,
  "Lateral Movement": 14,
  "Command and Control": 12,
  "Credential Access": 12,
  "Privilege Escalation": 10,
  "Defense Evasion": 8,
  Persistence: 8,
  Execution: 6,
  Collection: 6,
  "Initial Access": 6,
  Discovery: 3,
};

function levelFromScore(score: number): RiskLevel {
  if (score >= 75) return "Critical";
  if (score >= 50) return "High";
  if (score >= 25) return "Medium";
  return "Low";
}

/**
 * Looks up the highest CVSS score among the given CVE IDs from our own
 * cve_records table (populated by the live CVE.org/NVD sync). Returns null
 * if none of the CVEs are in our database yet.
 */
async function highestKnownCvss(cveIds: string[]): Promise<{ cveId: string; cvss: number } | null> {
  if (cveIds.length === 0) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("cve_records")
    .select("cve_id, cvss")
    .in("cve_id", cveIds)
    .not("cvss", "is", null)
    .order("cvss", { ascending: false })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  const row = data[0];
  return row.cvss == null ? null : { cveId: row.cve_id, cvss: row.cvss };
}

export async function assessRisk(
  entities: EntityExtractionResult,
  techniques: MitreTechnique[],
): Promise<RiskAssessment> {
  const factors: RiskFactor[] = [];
  let score = 0;

  const cveHit = await highestKnownCvss(entities.byType.cve ?? []);
  if (cveHit) {
    const points = Math.round(cveHit.cvss * 3.4); // CVSS 0-10 -> up to ~34 pts
    score += points;
    factors.push({ label: `${cveHit.cveId} has a CVSS score of ${cveHit.cvss}`, points });
  } else if ((entities.byType.cve ?? []).length > 0) {
    score += 10;
    factors.push({ label: `References ${entities.byType.cve.length} CVE(s) not yet in our database`, points: 10 });
  }

  const iocCount =
    (entities.byType.ip?.length ?? 0) +
    (entities.byType.domain?.length ?? 0) +
    (entities.byType.hash?.length ?? 0) +
    (entities.byType.url?.length ?? 0);
  if (iocCount > 0) {
    const points = Math.min(20, iocCount * 4);
    score += points;
    factors.push({ label: `${iocCount} concrete indicator(s) of compromise identified`, points });
  }

  if ((entities.byType.malware?.length ?? 0) > 0) {
    score += 12;
    factors.push({ label: `Known malware family identified: ${entities.byType.malware.join(", ")}`, points: 12 });
  }

  if ((entities.byType.threat_actor?.length ?? 0) > 0) {
    score += 15;
    factors.push({ label: `Attributed to known threat actor: ${entities.byType.threat_actor.join(", ")}`, points: 15 });
  }

  const tacticsSeen = new Set(techniques.map((t) => t.tactic));
  let tacticPoints = 0;
  for (const tactic of tacticsSeen) {
    tacticPoints += TACTIC_WEIGHT[tactic] ?? 4;
  }
  if (tacticPoints > 0) {
    tacticPoints = Math.min(40, tacticPoints);
    score += tacticPoints;
    factors.push({ label: `MITRE tactics observed: ${[...tacticsSeen].join(", ")}`, points: tacticPoints });
  }

  score = Math.max(0, Math.min(100, score));
  const riskLevel = levelFromScore(score);

  // Impact leans on tactic severity + CVSS; likelihood leans on how much
  // concrete, corroborating evidence (IOCs, named actor/malware) was found.
  const impactScore = Math.min(100, (cveHit ? cveHit.cvss * 8 : 0) + tacticPoints * 1.5);
  const likelihoodScore = Math.min(
    100,
    iocCount * 12 + (entities.byType.malware?.length ? 30 : 0) + (entities.byType.threat_actor?.length ? 30 : 0),
  );

  return {
    score,
    riskLevel,
    impact: levelFromScore(impactScore),
    likelihood: levelFromScore(likelihoodScore),
    factors: factors.sort((a, b) => b.points - a.points),
  };
}
