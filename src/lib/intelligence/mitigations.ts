// Converts the structured analysis (entities + MITRE techniques + risk) into
// concrete, actionable recommendations — the final stage of the pipeline.
// Mitigation text is condensed from MITRE ATT&CK's own published mitigations
// per technique, plus entity-specific actions (patch this CVE, block this
// indicator) generated directly from what was actually found in the report.

import type { EntityExtractionResult } from "./entities";
import type { MitreTechnique } from "./mitre";
import type { RiskAssessment } from "./risk";

export interface MitigationRecommendation {
  technique?: string;
  description: string;
  priority: "Immediate" | "High" | "Standard";
}

// Condensed from MITRE ATT&CK's published mitigation guidance per technique ID.
const MITRE_MITIGATIONS: Record<string, string> = {
  T1566: "Enable email attachment/link sandboxing and user security-awareness training on phishing recognition.",
  T1190: "Patch the exploited application immediately and place it behind a WAF where possible.",
  T1078: "Force a password reset on the affected account and enable MFA on all privileged accounts.",
  T1133: "Restrict external remote access to a VPN with MFA; disable unused RDP/VPN endpoints.",
  T1059: "Restrict PowerShell/script execution via constrained language mode and application control (e.g. WDAC/AppLocker).",
  T1204: "Reinforce user training and deploy attachment detonation / URL rewriting on email gateways.",
  T1053: "Audit scheduled tasks/cron jobs regularly and alert on new task creation by non-admin accounts.",
  T1547: "Audit autostart locations (registry Run keys, startup folders) and restrict write access.",
  T1136: "Alert on new account creation outside of your IAM/HR provisioning workflow.",
  T1505: "Scan web-facing servers for unauthorized files/web shells; enforce file-integrity monitoring.",
  T1055: "Enable endpoint protection with process-injection behavioral detection.",
  T1068: "Apply the latest OS/application patches; remove unnecessary local admin rights.",
  T1027: "Deploy EDR with unpacking/behavioral analysis rather than signature-only AV.",
  T1070: "Forward logs to a centralized, write-once SIEM so local log deletion doesn't destroy evidence.",
  T1562: "Enable tamper protection on EDR/AV and alert on security-service stop events.",
  T1003: "Enable Credential Guard / LSA Protection and restrict local admin token access.",
  T1110: "Enforce account lockout policies and monitor for high-volume auth failures.",
  T1558: "Enforce AES Kerberos encryption and monitor for abnormal ticket-granting requests.",
  T1087: "Alert on bulk directory enumeration (e.g. repeated `net user`/LDAP queries) from a single host.",
  T1082: "Baseline normal recon-tool usage and alert on systeminfo/whoami chains from unexpected accounts.",
  T1046: "Segment the network and alert on internal port-scanning behavior.",
  T1021: "Restrict lateral admin protocols (SMB/WMI/PsExec) between workstations; require jump hosts.",
  T1550: "Rotate credentials for any account whose hash/ticket may have been captured; enable Credential Guard.",
  T1005: "Monitor for large local file staging/archiving activity (zip/rar creation) before exfil.",
  T1114: "Enable mailbox audit logging and alert on new mail-forwarding rules.",
  T1071: "Block known C2 infrastructure at the firewall/proxy and hunt for beaconing patterns in netflow.",
  T1105: "Restrict outbound access to package/file-hosting domains from servers that don't need it.",
  T1090: "Block known anonymization/proxy infrastructure (e.g. Tor exit nodes) at the network edge.",
  T1041: "Deploy DLP/network egress monitoring on the same channel used for C2.",
  T1567: "Restrict access to cloud storage/file-sharing services from servers handling sensitive data.",
  T1486: "Ensure offline, immutable backups exist and test restoration procedures now, before this is needed live.",
  T1490: "Restrict `vssadmin`/backup-deletion commands via application control policies.",
  T1489: "Alert on unexpected service-stop events for critical business/security services.",
};

export function generateMitigations(
  entities: EntityExtractionResult,
  techniques: MitreTechnique[],
  risk: RiskAssessment,
): MitigationRecommendation[] {
  const recs: MitigationRecommendation[] = [];

  for (const t of techniques) {
    const mitigation = MITRE_MITIGATIONS[t.id];
    if (!mitigation) continue;
    recs.push({
      technique: `${t.id} ${t.name}`,
      description: mitigation,
      priority: risk.riskLevel === "Critical" || risk.riskLevel === "High" ? "Immediate" : "High",
    });
  }

  for (const cveId of entities.byType.cve ?? []) {
    recs.push({
      technique: cveId,
      description: `Apply the vendor patch for ${cveId} and confirm the fixed version is deployed across all affected assets.`,
      priority: "Immediate",
    });
  }

  const blockable = [...(entities.byType.ip ?? []), ...(entities.byType.domain ?? []), ...(entities.byType.url ?? [])];
  if (blockable.length > 0) {
    recs.push({
      description: `Block the following indicator(s) at the firewall/EDR: ${blockable.slice(0, 8).join(", ")}${blockable.length > 8 ? "…" : ""}.`,
      priority: "Immediate",
    });
  }

  for (const hash of entities.byType.hash ?? []) {
    recs.push({
      description: `Add file hash ${hash} to your EDR/AV blocklist and search the environment for its presence.`,
      priority: "High",
    });
  }

  if ((entities.byType.malware?.length ?? 0) > 0) {
    recs.push({
      description: `Run an environment-wide sweep for known ${entities.byType.malware.join(", ")} indicators and persistence mechanisms.`,
      priority: "Immediate",
    });
  }

  if (recs.length === 0) {
    recs.push({
      description: "No specific automated recommendation could be generated from the available text — have an analyst review manually.",
      priority: "Standard",
    });
  }

  const priorityOrder = { Immediate: 0, High: 1, Standard: 2 } as const;
  return recs
    .sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])
    .filter((r, i, arr) => arr.findIndex((o) => o.description === r.description) === i)
    .slice(0, 10);
}
