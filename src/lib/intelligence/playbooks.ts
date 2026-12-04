// Response playbooks: concrete, executable action steps per MITRE
// technique — the "do something about it" layer on top of the existing
// mitigation *recommendations* (which describe what should be done; these
// describe what an analyst can trigger with one click).
//
// Some actions are genuinely real (paging on-call via PagerDuty, confirming
// an indicator is live on the public blocklist feed). Others (isolating a
// host, forcing a password reset, quarantining email) are honestly labeled
// as simulated — this app isn't connected to a real EDR/IAM/mail gateway
// yet, but the workflow, audit trail, and one-click UI are real and ready
// to be wired to a live integration later.

export type PlaybookActionType =
  | "isolate_host"
  | "reset_credentials"
  | "block_indicators"
  | "page_oncall"
  | "verify_backups"
  | "quarantine_email"
  | "notify_soc";

export interface PlaybookAction {
  id: string;
  label: string;
  description: string;
  actionType: PlaybookActionType;
}

export interface Playbook {
  techniqueId: string;
  name: string;
  actions: PlaybookAction[];
}

const PLAYBOOKS: Record<string, Playbook> = {
  T1486: {
    techniqueId: "T1486",
    name: "Ransomware Containment",
    actions: [
      { id: "isolate", label: "Isolate affected host(s)", description: "Disconnect infected endpoints from the network to stop lateral encryption.", actionType: "isolate_host" },
      { id: "page", label: "Page on-call responder", description: "Escalate immediately — ransomware is a stop-the-clock event.", actionType: "page_oncall" },
      { id: "backups", label: "Verify backup integrity", description: "Confirm offline/immutable backups were not touched in the same window.", actionType: "verify_backups" },
      { id: "block", label: "Confirm indicators on blocklist", description: "Ensure extracted IOCs are present on the live threat-intel feed for firewall/EDR enforcement.", actionType: "block_indicators" },
    ],
  },
  T1490: {
    techniqueId: "T1490",
    name: "Backup Sabotage Response",
    actions: [
      { id: "backups", label: "Verify backup integrity", description: "Check whether shadow copies/backup jobs were deleted or disabled.", actionType: "verify_backups" },
      { id: "page", label: "Page on-call responder", description: "Escalate — this often precedes a ransomware detonation.", actionType: "page_oncall" },
    ],
  },
  T1078: {
    techniqueId: "T1078",
    name: "Compromised Account Response",
    actions: [
      { id: "reset", label: "Force password reset", description: "Reset credentials and revoke active sessions for the affected account.", actionType: "reset_credentials" },
      { id: "notify", label: "Notify SOC", description: "Log this for team awareness and shift handoff.", actionType: "notify_soc" },
    ],
  },
  T1003: {
    techniqueId: "T1003",
    name: "Credential Dumping Response",
    actions: [
      { id: "isolate", label: "Isolate affected host(s)", description: "Contain the host where LSASS/credential material was accessed.", actionType: "isolate_host" },
      { id: "reset", label: "Force password reset (org-wide if scope unclear)", description: "Rotate credentials for any account that may have been cached on the host.", actionType: "reset_credentials" },
      { id: "notify", label: "Notify SOC", description: "Log for team awareness.", actionType: "notify_soc" },
    ],
  },
  T1110: {
    techniqueId: "T1110",
    name: "Brute Force Response",
    actions: [
      { id: "reset", label: "Force password reset", description: "Rotate credentials for the targeted account(s).", actionType: "reset_credentials" },
      { id: "block", label: "Confirm source IP on blocklist", description: "Ensure the attacking IP is present on the live threat-intel feed.", actionType: "block_indicators" },
    ],
  },
  T1566: {
    techniqueId: "T1566",
    name: "Phishing Response",
    actions: [
      { id: "quarantine", label: "Quarantine matching emails org-wide", description: "Remove the phishing message from all inboxes it was delivered to.", actionType: "quarantine_email" },
      { id: "block", label: "Confirm indicators on blocklist", description: "Ensure sender domain/links are present on the live threat-intel feed.", actionType: "block_indicators" },
      { id: "notify", label: "Notify SOC", description: "Log for team awareness.", actionType: "notify_soc" },
    ],
  },
  T1021: {
    techniqueId: "T1021",
    name: "Lateral Movement Containment",
    actions: [
      { id: "isolate", label: "Isolate affected host(s)", description: "Contain hosts involved in the lateral movement chain.", actionType: "isolate_host" },
      { id: "reset", label: "Force password reset", description: "Rotate credentials used for the lateral hop (service/admin accounts).", actionType: "reset_credentials" },
      { id: "page", label: "Page on-call responder", description: "Escalate — active lateral movement needs fast response.", actionType: "page_oncall" },
    ],
  },
  T1071: {
    techniqueId: "T1071",
    name: "C2 Communication Response",
    actions: [
      { id: "block", label: "Confirm C2 indicators on blocklist", description: "Ensure the C2 domain/IP is present on the live threat-intel feed for enforcement.", actionType: "block_indicators" },
      { id: "isolate", label: "Isolate beaconing host(s)", description: "Contain any host observed communicating with the C2 infrastructure.", actionType: "isolate_host" },
    ],
  },
  T1041: {
    techniqueId: "T1041",
    name: "Data Exfiltration Response",
    actions: [
      { id: "isolate", label: "Isolate affected host(s)", description: "Cut off the exfiltration channel immediately.", actionType: "isolate_host" },
      { id: "page", label: "Page on-call responder", description: "Escalate — data may already be leaving the environment.", actionType: "page_oncall" },
      { id: "block", label: "Confirm indicators on blocklist", description: "Ensure the exfil destination is present on the live threat-intel feed.", actionType: "block_indicators" },
    ],
  },
  T1567: {
    techniqueId: "T1567",
    name: "Cloud Exfiltration Response",
    actions: [
      { id: "isolate", label: "Isolate affected host(s)", description: "Cut off access to the cloud storage/file-sharing service in use.", actionType: "isolate_host" },
      { id: "page", label: "Page on-call responder", description: "Escalate — data may already be leaving the environment.", actionType: "page_oncall" },
    ],
  },
};

export function getPlaybook(techniqueId: string): Playbook | undefined {
  return PLAYBOOKS[techniqueId];
}

export function listPlaybookTechniqueIds(): string[] {
  return Object.keys(PLAYBOOKS);
}
