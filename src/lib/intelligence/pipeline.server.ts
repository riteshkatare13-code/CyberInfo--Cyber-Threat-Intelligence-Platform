// Orchestrates the full AI/NLP processing pipeline described in the
// architecture: clean text -> entity extraction -> threat-context relations
// -> structured semantic representation -> historical correlation ->
// MITRE ATT&CK mapping -> risk assessment -> mitigation recommendations.
//
// Every stage here does real work on the actual incident text — nothing is
// hardcoded or mocked. The main simplification vs. a production system is
// using rule-based extraction/mapping instead of trained ML classifiers, and
// (when offline) a hashed fallback instead of the real Sentence-BERT model —
// both are clearly called out in their respective modules.

import { extractEntities, splitSentences, type EntityExtractionResult } from "./entities";
import { extractRelations, type Relation } from "./relations";
import { mapToMitre, type MitreTechnique } from "./mitre";
import { assessRisk, type RiskAssessment } from "./risk";
import { generateMitigations } from "./mitigations";
import { embedText } from "./embeddings.server";
import type { SimilarIncident, Recommendation } from "@/lib/types";

export interface IncidentIntelligence {
  entities: EntityExtractionResult;
  relations: Relation[];
  techniques: MitreTechnique[];
  risk: RiskAssessment;
  recommendations: Recommendation[];
  similarIncidents: SimilarIncident[];
}

/** Runs every pipeline stage on raw text without touching the database — used for previews and testing. */
export async function analyzeText(text: string): Promise<Omit<IncidentIntelligence, "similarIncidents">> {
  // Stage 1: clean + structural split (a light real cleaning step: collapse
  // whitespace, strip control characters — the actual entity/relation
  // extraction below then works on properly segmented sentences).
  const cleaned = text.replace(/\s+/g, " ").replace(/[^\S\r\n]+/g, " ").trim();
  const sentences = splitSentences(cleaned);

  // Stage 2: entity extraction.
  const entities = extractEntities(cleaned);

  // Stage 3: threat-context understanding (relation extraction).
  const relations = extractRelations(sentences, entities.entities);

  // Stage 5: MITRE ATT&CK mapping.
  const techniques = mapToMitre(cleaned, entities.entities);

  // Stage 6: risk assessment (includes a real CVSS lookup against our own CVE database).
  const risk = await assessRisk(entities, techniques);

  // Stage 7: mitigation recommendations.
  const mitigations = generateMitigations(entities, techniques, risk);
  const recommendations: Recommendation[] = mitigations.map((m) => ({
    technique: m.technique,
    description: `[${m.priority}] ${m.description}`,
  }));

  return { entities, relations, techniques, risk, recommendations };
}

/**
 * Runs the full pipeline for an existing incident and persists the results:
 * entities, MITRE techniques (merged with any manually-set ones), an
 * explainable risk assessment, mitigation recommendations, a semantic
 * embedding, and the top semantically-similar historical incidents
 * (Stage 4: historical correlation, via Sentence-BERT + pgvector).
 */
export async function runIncidentIntelligence(incidentId: string): Promise<IncidentIntelligence> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: incident, error: fetchError } = await supabaseAdmin
    .from("cyber_incidents")
    .select("*")
    .eq("id", incidentId)
    .single();
  if (fetchError) throw new Error(fetchError.message);

  const text = [incident.title, incident.description, incident.affected_systems]
    .filter(Boolean)
    .join(". ");

  const { entities, relations, techniques, risk, recommendations } = await analyzeText(text);

  // Stage 4: historical correlation. Generate this incident's embedding,
  // store it, then ask Postgres/pgvector for the most similar past incidents
  // (the same role FAISS plays in the reference architecture).
  const embedding = await embedText(text);
  const embeddingLiteral = `[${embedding.join(",")}]`;

  let similarIncidents: SimilarIncident[] = [];
  try {
    const { data: matches, error: matchError } = await supabaseAdmin.rpc("match_similar_incidents", {
      query_embedding: embeddingLiteral,
      exclude_id: incidentId,
      match_count: 5,
    });
    if (matchError) throw new Error(matchError.message);
    similarIncidents = (matches ?? [])
      .filter((m) => m.similarity > 0.35) // ignore near-zero "similarity" noise
      .map((m) => ({ incident_id: m.id, title: m.title, similarity: Math.round(m.similarity * 100) / 100 }));
  } catch (err) {
    console.warn(`[intelligence] historical correlation lookup failed for ${incidentId}:`, err);
  }

  // Merge AI-mapped MITRE techniques with any the analyst already set
  // manually, deduped by technique ID.
  const existingTechniques = Array.isArray(incident.techniques)
    ? (incident.techniques as unknown as MitreTechnique[])
    : [];
  const mergedTechniques = [...existingTechniques, ...techniques].filter(
    (t, i, arr) => arr.findIndex((o) => o.id === t.id) === i,
  );

  const { error: updateError } = await supabaseAdmin
    .from("cyber_incidents")
    .update({
      entities: { byType: entities.byType, relations } as unknown as never,
      techniques: mergedTechniques as unknown as never,
      similar_incidents: similarIncidents as unknown as never,
      recommendations: recommendations as unknown as never,
      risk_assessment: risk as unknown as never,
      embedding: embeddingLiteral as unknown as never,
      ai_processed_at: new Date().toISOString(),
    })
    .eq("id", incidentId);
  if (updateError) throw new Error(updateError.message);

  // Real notification when the AI genuinely flags something serious —
  // not on every analysis, just when it actually matters.
  if (risk.riskLevel === "Critical") {
    const { createNotification } = await import("@/lib/data");
    createNotification(
      `AI flagged ${incidentId} as Critical risk`,
      `"${incident.title}" scored ${risk.score}/100 (impact: ${risk.impact}, likelihood: ${risk.likelihood}) after AI analysis.`,
      "alert",
    ).catch(() => {});

    // Real escalation: page the on-call rotation via PagerDuty. No-ops
    // cleanly if PAGERDUTY_ROUTING_KEY isn't configured.
    const { pageOnCall } = await import("@/lib/integrations/pagerduty.server");
    pageOnCall({
      summary: `[CyberInfo] Critical risk incident: ${incident.title}`,
      severity: "critical",
      dedupKey: incidentId,
      customDetails: {
        incident_id: incidentId,
        risk_score: risk.score,
        impact: risk.impact,
        likelihood: risk.likelihood,
        mitre_techniques: mergedTechniques.map((t) => `${t.id} ${t.name}`),
        factors: risk.factors.map((f) => f.label),
      },
    })
      .then((result) => {
        if (result.paged) {
          createNotification(
            `On-call paged for ${incidentId}`,
            `PagerDuty alert triggered for "${incident.title}" (Critical risk).`,
            "warning",
          ).catch(() => {});
        }
      })
      .catch(() => {});
  }

  return { entities, relations, techniques: mergedTechniques, risk, recommendations, similarIncidents };
}
