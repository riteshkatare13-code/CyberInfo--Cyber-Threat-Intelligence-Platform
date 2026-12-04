// Gatekeeper for the "upload a PDF/URL" incident-creation path.
//
// Policy: DENY BY DEFAULT. A PDF or URL is accepted only when its text
// shows evidence of an actual security incident / advisory — i.e. something
// that HAPPENED (or a disclosed vulnerability), not merely a document that
// mentions security vocabulary. Résumés, vendor marketing, security policies,
// training material, fiction and keyword spam all mention "malware" or
// "incident response" without describing an occurrence, so vocabulary alone
// is never enough.
//
// A document passes only if ALL of the following hold:
//   1. It is long enough to evaluate.
//   2. THREAT signal   — attack-side terms (breach, ransomware, exploited…)
//                        or a hard IOC (CVE id, named malware/actor, hash).
//   3. OCCURRENCE signal — narrative evidence that something happened
//                        (detected, discovered, isolated, exfiltrated, …).
//   4. Combined score meets the threshold.
//   5. It is not dominated by non-incident markers (résumé, marketing,
//      policy/training, fiction) and not keyword-stuffed.
//
// Fully deterministic and auditable — no model download, no embeddings.

import { extractEntities, splitSentences } from "./entities";

export interface ReportValidationResult {
  valid: boolean;
  /** Normalized incident-confidence score from 0 to 100. */
  score: number;
  /** Matched indicators/signals that explain why the report passed or failed. */
  matchedIndicators: string[];
  /** Human-readable reason, set when valid is false — shown to the user as-is. */
  reason?: string;
  /** Diagnostic signal counts, useful for logging/debugging a rejection. */
  signal: {
    keywordMatches: string[];
    strongEntityTypes: string[];
    weakEntityTypes?: string[];
    occurrenceMatches?: string[];
    detailMatches?: string[];
    negativeCategories?: string[];
    score: number;
    semanticSimilarity?: number;
  };
}

const MIN_TEXT_LENGTH = 150;
const MIN_WORDS = 30;
const SCORE_THRESHOLD = 45; // normalized confidence score (0-100)
const MAX_KEYWORD_DENSITY = 0.2; // share of all words that are threat terms

const REJECT_MESSAGE =
  "This document doesn't appear to be a cybersecurity incident report. Only genuine incident reports, " +
  "breach/attack write-ups, vulnerability disclosures or security advisories can be submitted this way.";

// ---- THREAT terms (attack-side vocabulary only) ---------------------------
// Defensive/generic words (firewall, mitigation, remediation, SOC team,
// incident response, threat intelligence, endpoint detection, disclosed…)
// are intentionally NOT here: they are standard résumé/marketing/policy
// vocabulary and say nothing about whether an incident occurred.
const THREAT_TERMS = [
  "data breach", "breach", "breached", "compromise", "compromised", "exploit", "exploited", "exploitation",
  "vulnerability", "vulnerabilities", "attack", "attacks", "attacker", "attackers", "malware", "ransomware",
  "ransom note", "phishing", "spear phishing", "trojan", "backdoor", "ddos", "denial of service",
  "unauthorized access", "unauthorised access", "data leak", "data exfiltration", "exfiltrated",
  "credential theft", "stolen credentials", "intrusion", "anomalous activity", "suspicious activity",
  "indicators of compromise", "threat actor", "zero-day", "sql injection", "cross-site scripting",
  "privilege escalation", "lateral movement", "command and control", "c2 server", "encrypted files",
  "social engineering", "brute force", "credential stuffing", "account takeover", "insider threat",
  "exposed database", "leaked credentials", "dark web", "cve-", "cvss", "hacked", "hacker", "stolen",
  "leaked", "got into", "broke into", "unauthorized", "unauthorised", "defaced", "botnet", "spyware",
];

// ---- OCCURRENCE terms (evidence that something actually happened) ---------
const OCCURRENCE_TERMS = [
  "detected", "discovered", "identified", "observed", "noticed", "found out", "confirmed", "occurred",
  "happened", "began", "started", "reported", "notified", "isolated", "contained", "shut down", "taken offline",
  "took offline", "locked out", "affected", "impacted", "encrypted", "exfiltrated", "compromised", "exploited",
  "breached", "stole", "stolen", "copied", "leaked", "demanded", "hit by", "targeted", "infected",
  "investigat", "revoked", "rotated", "restored", "patched", "was able to", "gained access", "disclosed",
  "triggered", "alerted", "escalated", "called the police", "contacted law enforcement",
];

// ---- Concrete details a real report tends to contain ----------------------
const DETAIL_PATTERNS: Array<[string, RegExp]> = [
  ["date", /\b(?:\d{1,2}[\s/-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{4}-\d{2}-\d{2}|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|last (?:week|month|night)|yesterday)\b/i],
  ["count", /\b\d[\d,.]*\s*(?:k|m|thousand|million|billion)?\s*(?:records|users|accounts|customers|files|devices|endpoints|systems|servers|hosts|machines|employees)\b|\b(?:\w+\s+)?(?:thousand|million)\s+(?:records|users|accounts|customers|files)\b/i],
  ["system", /\b(?:server|database|workstation|laptop|domain controller|file share|mailbox|vpn|portal|network|endpoint|application|website|cloud|api)\b/i],
];

// ---- NON-incident categories ------------------------------------------------
const NEGATIVE_CATEGORIES: Record<string, RegExp[]> = {
  resume: [/\b(?:resume|curriculum vitae|cv)\b/i, /\b(?:work experience|years of experience|professional summary|career objective|references available)\b/i, /\b(?:skills|education|certifications?)\s*:/i, /\bbachelor|master of science|b\.?sc|m\.?sc\b/i],
  marketing: [/\b(?:request a demo|book a demo|free trial|contact (?:our )?sales|buy now|get started|pricing|per endpoint|per user|our (?:platform|solution|product)|why choose us|sign up today|subscribe)\b/i],
  policy_training: [/\b(?:this policy|policy statement|acceptable use|employees (?:must|should|shall)|you must|must not|shall not|awareness training|best practices|how to (?:avoid|protect|prevent)|tips for|quiz|course (?:outline|syllabus)|learning objectives)\b/i],
  fiction: [/\b(?:chapter \d+|once upon a time|dragon|wizard|spells?|novel|his heart|her heart|screenplay|fan ?fiction)\b/i],
  recipe_other: [/\b(?:ingredients?|preheat|teaspoon|tablespoon|serves \d+|invoice number|purchase order|lorem ipsum|terms and conditions)\b/i],
};

// Dictionary names that are also ordinary English words / common names.
// A bare match must not count as a hard IOC.
const AMBIGUOUS_ENTITY_NAMES = new Set([
  "play", "royal", "hive", "flame", "medusa", "cuba", "snatch", "maze", "empire", "zeus", "anonymous",
  "lapsus", "gallium", "barium", "cactus", "responder", "hydra", "sliver", "regin", "triton", "turla",
]);

const OCCURRENCE_RE = new RegExp(`\\b(${OCCURRENCE_TERMS.map(esc).join("|")})`, "gi");
const THREAT_RE = new RegExp(`\\b(${THREAT_TERMS.map(esc).join("|")})`, "gi");

function esc(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function reject(reason: string, signal: ReportValidationResult["signal"]): ReportValidationResult {
  return {
    valid: false,
    score: signal.score,
    matchedIndicators: buildMatchedIndicators(signal),
    reason,
    signal,
  };
}

function buildMatchedIndicators(signal: ReportValidationResult["signal"]): string[] {
  return [
    ...signal.keywordMatches.map((v) => `Threat: ${v}`),
    ...(signal.strongEntityTypes ?? []).map((v) => `IOC type: ${v}`),
    ...(signal.weakEntityTypes ?? []).map((v) => `Weak IOC type: ${v}`),
    ...(signal.occurrenceMatches ?? []).map((v) => `Occurrence: ${v}`),
    ...(signal.detailMatches ?? []).map((v) => `Detail: ${v}`),
    ...(signal.negativeCategories ?? []).map((v) => `Negative: ${v}`),
  ].slice(0, 30);
}

/**
 * Decides whether extracted document text describes a real cybersecurity
 * incident, breach, attack, vulnerability disclosure or advisory. Called
 * right after extraction, before an incident row is ever created from an
 * uploaded PDF or URL. Anything else is denied.
 */
export async function validateIncidentReport(text: string, title: string): Promise<ReportValidationResult> {
  const trimmed = text.trim();
  const empty = { keywordMatches: [], strongEntityTypes: [], score: 0 };

  if (trimmed.length < MIN_TEXT_LENGTH || trimmed.split(/\s+/).length < MIN_WORDS) {
    return reject(
      "This document is too short to evaluate as an incident report. Provide a fuller report that says what happened, when, and what was affected.",
      empty,
    );
  }

  const combined = `${title}. ${trimmed}`;
  const lower = combined.toLowerCase();
  const wordCount = combined.split(/\s+/).length;

  // --- Threat signal ---------------------------------------------------------
  const threatAll = Array.from(combined.matchAll(THREAT_RE), (m) => m[1].toLowerCase());
  const keywordMatches = [...new Set(threatAll)];

  const entities = extractEntities(combined);
  const hardIocTypes = ["cve", "malware", "threat_actor", "hash"] as const;
  const strongEntityTypes = hardIocTypes.filter((t) =>
    (entities.byType[t] ?? []).some((v) => t === "cve" || t === "hash" || !AMBIGUOUS_ENTITY_NAMES.has(v.toLowerCase())),
  );
  const weakEntityTypes = (["ip", "domain", "url", "email", "tool"] as const).filter(
    (t) => (entities.byType[t]?.length ?? 0) > 0,
  );

  // --- Occurrence + detail signals ------------------------------------------
  const occurrenceMatches = [...new Set(Array.from(combined.matchAll(OCCURRENCE_RE), (m) => m[1].toLowerCase()))];
  const detailMatches = DETAIL_PATTERNS.filter(([, re]) => re.test(combined)).map(([name]) => name);
  if (weakEntityTypes.includes("ip") || weakEntityTypes.includes("domain")) detailMatches.push("ioc");

  // --- Negative categories ---------------------------------------------------
  const negativeCategories = Object.entries(NEGATIVE_CATEGORIES)
    .filter(([, res]) => res.filter((re) => re.test(lower)).length >= 1)
    .map(([name]) => name);

  const isAdvisory = strongEntityTypes.includes("cve") && /\b(?:vulnerab|exploit|patch|affected versions?|cvss)/i.test(combined);

  // Weighted, deterministic 0-100 confidence score. The weights reward
  // multiple independent signals rather than a single keyword hit, while
  // giving a legitimate CVE advisory a small explicit boost.
  const rawScore =
    Math.min(keywordMatches.length, 6) * 4 +
    Math.min(strongEntityTypes.length, 4) * 6 +
    Math.min(occurrenceMatches.length, 3) * 5 +
    Math.min(detailMatches.length, 3) * 4 +
    (wordCount >= 80 ? 5 : wordCount >= 50 ? 3 : 0) +
    (isAdvisory ? 15 : 0) -
    negativeCategories.length * 10;
  const score = Math.max(0, Math.min(100, Math.round((rawScore / 95) * 100)));

  const signal = {
    keywordMatches,
    strongEntityTypes: [...strongEntityTypes],
    weakEntityTypes: [...weakEntityTypes],
    occurrenceMatches,
    detailMatches,
    negativeCategories,
    score,
  };

  // Gate 1: must have a threat signal.
  if (keywordMatches.length === 0 && strongEntityTypes.length === 0) {
    return reject(REJECT_MESSAGE, signal);
  }
  // Gate 2: must show that something actually happened (or a CVE advisory).
  if (occurrenceMatches.length === 0 && !isAdvisory) {
    return reject(
      REJECT_MESSAGE +
        " The text mentions security topics but doesn't describe an actual event (what was detected, affected or contained).",
      signal,
    );
  }
  // Gate 3: keyword stuffing.
  if (threatAll.length / wordCount > MAX_KEYWORD_DENSITY) {
    return reject(REJECT_MESSAGE + " The text looks like a list of keywords rather than a report.", signal);
  }
  // Gate 4: threat terms must appear in more than one sentence for longer docs.
  if (wordCount > 80) {
    const sentencesWithThreat = splitSentences(combined).filter((s) => new RegExp(THREAT_RE.source, "i").test(s)).length;
    if (sentencesWithThreat < 2 && strongEntityTypes.length === 0) {
      return reject(REJECT_MESSAGE + " Security terms appear only incidentally in an otherwise unrelated document.", signal);
    }
  }
  // Gate 5: non-incident document types override weak positive signal.
  if (negativeCategories.length > 0 && strongEntityTypes.length === 0 && score < SCORE_THRESHOLD + 3) {
    return reject(
      REJECT_MESSAGE + ` It looks like ${negativeCategories.map((c) => c.replace("_", "/")).join(", ")} content.`,
      signal,
    );
  }
  // Gate 6: overall score.
  if (score < SCORE_THRESHOLD) {
    return reject(REJECT_MESSAGE, signal);
  }

  return {
    valid: true,
    score,
    matchedIndicators: buildMatchedIndicators(signal),
    signal,
  };
}
