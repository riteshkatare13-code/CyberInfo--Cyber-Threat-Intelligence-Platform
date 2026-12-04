// Threat-context understanding: given the entities pulled out of the text,
// determine how they relate to each other — e.g. "malware X exploited
// vulnerability Y" rather than just knowing X and Y both appeared somewhere.
//
// A production system would use a trained relation-extraction model. Here we
// use a lightweight, real technique: for each sentence containing 2+
// entities, look for a security-relevant verb connecting them and record a
// (subject, verb, object) triple. This is simplified but genuinely
// functional — it correctly reads "Emotet exploited CVE-2021-44228" as a
// real relation, not just two unrelated mentions.

import type { ExtractedEntity } from "./entities";

export interface Relation {
  subject: string;
  verb: string;
  object: string;
  sentence: string;
}

const RELATION_VERBS = [
  "exploited", "exploit", "exploits",
  "used", "uses", "using",
  "deployed", "deploys", "deploying",
  "delivered", "delivers", "delivering",
  "dropped", "drops", "dropping",
  "executed", "executes", "executing",
  "compromised", "compromises", "compromising",
  "targeted", "targets", "targeting",
  "leveraged", "leverages", "leveraging",
  "installed", "installs", "installing",
  "infected", "infects", "infecting",
  "attributed to", "linked to", "associated with",
  "downloaded", "downloads",
  "communicated with", "communicates with", "beaconed to", "beacons to",
];

const VERB_RE = new RegExp(`\\b(${RELATION_VERBS.join("|")})\\b`, "i");

/**
 * Extracts (subject, verb, object) relations from sentences that mention two
 * or more entities and a security-relevant verb between them.
 */
export function extractRelations(sentences: string[], entities: ExtractedEntity[]): Relation[] {
  const relations: Relation[] = [];

  sentences.forEach((sentence, sentenceIndex) => {
    const inSentence = entities.filter((e) => e.sentenceIndex === sentenceIndex);
    if (inSentence.length < 2) return;

    const verbMatch = sentence.match(VERB_RE);
    if (!verbMatch) return;
    const verb = verbMatch[0].toLowerCase();
    const verbPos = sentence.toLowerCase().indexOf(verb);

    // Entities before the verb are treated as subjects, entities after as
    // objects — a simple but reasonable heuristic for English SVO sentences.
    const positioned = inSentence
      .map((e) => ({ e, pos: sentence.toLowerCase().indexOf(e.value.toLowerCase()) }))
      .filter((p) => p.pos >= 0);

    const subjects = positioned.filter((p) => p.pos < verbPos);
    const objects = positioned.filter((p) => p.pos >= verbPos);

    if (subjects.length === 0 || objects.length === 0) return;

    for (const s of subjects) {
      for (const o of objects) {
        if (s.e.value === o.e.value) continue;
        relations.push({ subject: s.e.value, verb, object: o.e.value, sentence: sentence.trim() });
      }
    }
  });

  return relations;
}
