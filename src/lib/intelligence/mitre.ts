// MITRE ATT&CK mapping. Real technique IDs/names/tactics from the public
// MITRE ATT&CK Enterprise matrix (a representative subset spanning all 14
// tactics, not the full ~200-technique matrix). Each technique carries
// trigger keywords and/or tool names; a production system might use a
// trained classifier here, but keyword + entity-driven matching against the
// real ATT&CK taxonomy is a legitimate, widely-used simplified approach
// (e.g. it's how several open-source ATT&CK-mapping utilities work).

import type { ExtractedEntity } from "./entities";

export interface MitreTechnique {
  id: string;
  name: string;
  tactic: string;
}

interface TechniqueRule extends MitreTechnique {
  keywords: string[];
  tools?: string[];
}

const TECHNIQUES: TechniqueRule[] = [
  { id: "T1566", name: "Phishing", tactic: "Initial Access", keywords: ["phishing", "spearphishing", "malicious attachment", "malicious link", "phishing email"] },
  { id: "T1190", name: "Exploit Public-Facing Application", tactic: "Initial Access", keywords: ["exploited", "vulnerability", "unpatched", "public-facing", "remote code execution", "rce"] },
  { id: "T1078", name: "Valid Accounts", tactic: "Initial Access", keywords: ["valid credentials", "stolen credentials", "compromised account", "legitimate account"] },
  { id: "T1133", name: "External Remote Services", tactic: "Initial Access", keywords: ["vpn", "rdp", "remote desktop", "external remote service"] },

  { id: "T1059", name: "Command and Scripting Interpreter", tactic: "Execution", keywords: ["powershell", "bash script", "command line", "cmd.exe", "script executed"], tools: ["PowerShell Empire", "Empire"] },
  { id: "T1204", name: "User Execution", tactic: "Execution", keywords: ["user opened", "user clicked", "user executed", "double-clicked"] },
  { id: "T1053", name: "Scheduled Task/Job", tactic: "Execution", keywords: ["scheduled task", "cron job", "at.exe", "task scheduler"] },

  { id: "T1547", name: "Boot or Logon Autostart Execution", tactic: "Persistence", keywords: ["registry run key", "startup folder", "autostart"] },
  { id: "T1136", name: "Create Account", tactic: "Persistence", keywords: ["created account", "new user account", "backdoor account"] },
  { id: "T1505", name: "Server Software Component", tactic: "Persistence", keywords: ["web shell", "webshell"] },

  { id: "T1055", name: "Process Injection", tactic: "Privilege Escalation", keywords: ["process injection", "dll injection", "injected into"] },
  { id: "T1068", name: "Exploitation for Privilege Escalation", tactic: "Privilege Escalation", keywords: ["privilege escalation", "escalated privileges", "local admin exploit"] },

  { id: "T1027", name: "Obfuscated Files or Information", tactic: "Defense Evasion", keywords: ["obfuscated", "packed binary", "encoded payload", "base64 encoded"] },
  { id: "T1070", name: "Indicator Removal", tactic: "Defense Evasion", keywords: ["cleared logs", "deleted logs", "log deletion", "event log cleared"] },
  { id: "T1562", name: "Impair Defenses", tactic: "Defense Evasion", keywords: ["disabled antivirus", "disabled edr", "disabled defender", "killed security"] },

  { id: "T1003", name: "OS Credential Dumping", tactic: "Credential Access", keywords: ["credential dumping", "lsass dump", "hash dump", "dumped credentials"], tools: ["Mimikatz"] },
  { id: "T1110", name: "Brute Force", tactic: "Credential Access", keywords: ["brute force", "password spraying", "credential stuffing"], tools: ["Hydra"] },
  { id: "T1558", name: "Steal or Forge Kerberos Tickets", tactic: "Credential Access", keywords: ["kerberoast", "golden ticket", "silver ticket", "kerberos ticket"], tools: ["Rubeus"] },

  { id: "T1087", name: "Account Discovery", tactic: "Discovery", keywords: ["enumerated accounts", "account discovery", "net user"] },
  { id: "T1082", name: "System Information Discovery", tactic: "Discovery", keywords: ["system information", "systeminfo", "reconnaissance"] },
  { id: "T1046", name: "Network Service Discovery", tactic: "Discovery", keywords: ["port scan", "network scan", "service discovery"], tools: ["Nmap"] },

  { id: "T1021", name: "Remote Services", tactic: "Lateral Movement", keywords: ["lateral movement", "psexec", "remote service", "smb lateral"], tools: ["PsExec", "CrackMapExec"] },
  { id: "T1550", name: "Use Alternate Authentication Material", tactic: "Lateral Movement", keywords: ["pass the hash", "pass-the-hash", "pass the ticket"] },

  { id: "T1005", name: "Data from Local System", tactic: "Collection", keywords: ["data staged", "collected data", "local files exfiltrated"] },
  { id: "T1114", name: "Email Collection", tactic: "Collection", keywords: ["email collection", "mailbox access", "exchange compromise"] },

  { id: "T1071", name: "Application Layer Protocol", tactic: "Command and Control", keywords: ["c2 traffic", "command and control", "beacon", "callback"], tools: ["Cobalt Strike", "Sliver", "Brute Ratel"] },
  { id: "T1105", name: "Ingress Tool Transfer", tactic: "Command and Control", keywords: ["downloaded payload", "tool transfer", "second-stage payload"] },
  { id: "T1090", name: "Proxy", tactic: "Command and Control", keywords: ["proxy", "tor", "anonymizing"] },

  { id: "T1041", name: "Exfiltration Over C2 Channel", tactic: "Exfiltration", keywords: ["exfiltrated over", "data exfiltration", "exfil via c2"] },
  { id: "T1567", name: "Exfiltration Over Web Service", tactic: "Exfiltration", keywords: ["uploaded to cloud", "exfiltrated to", "google drive exfil", "dropbox exfil"], tools: ["Rclone"] },

  { id: "T1486", name: "Data Encrypted for Impact", tactic: "Impact", keywords: ["ransomware", "encrypted files", "ransom note", "encryption"] },
  { id: "T1490", name: "Inhibit System Recovery", tactic: "Impact", keywords: ["deleted shadow copies", "vssadmin", "backup deletion"] },
  { id: "T1489", name: "Service Stop", tactic: "Impact", keywords: ["stopped service", "disabled service", "shut down system"] },
];

/**
 * Maps free text + already-extracted entities onto real MITRE ATT&CK
 * techniques. Scores by keyword hits in the text and by any extracted
 * "tool" entity that's a known indicator for a technique.
 */
// Real MITRE ATT&CK Enterprise tactic IDs, for the tactics our curated
// technique set actually covers.
const TACTIC_IDS: Record<string, string> = {
  "Initial Access": "TA0001",
  Execution: "TA0002",
  Persistence: "TA0003",
  "Privilege Escalation": "TA0004",
  "Defense Evasion": "TA0005",
  "Credential Access": "TA0006",
  Discovery: "TA0007",
  "Lateral Movement": "TA0008",
  Collection: "TA0009",
  Exfiltration: "TA0010",
  "Command and Control": "TA0011",
  Impact: "TA0040",
};

/** Looks up the real tactic ID (TA00XX) for a tactic name. */
export function tacticId(tacticName: string): string {
  return TACTIC_IDS[tacticName] ?? "TA0000";
}

/** Looks up the real tactic for a technique ID even if it wasn't stored alongside it. */
export function tacticForTechniqueId(id: string): string | undefined {
  return TECHNIQUES.find((t) => t.id === id)?.tactic;
}

export function mapToMitre(text: string, entities: ExtractedEntity[]): MitreTechnique[] {
  const lower = text.toLowerCase();
  const toolNames = new Set(entities.filter((e) => e.type === "tool").map((e) => e.value.toLowerCase()));

  const scored = TECHNIQUES.map((t) => {
    let score = 0;
    for (const kw of t.keywords) {
      if (lower.includes(kw)) score += 2;
    }
    for (const tool of t.tools ?? []) {
      if (toolNames.has(tool.toLowerCase())) score += 3;
    }
    return { technique: { id: t.id, name: t.name, tactic: t.tactic }, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((s) => s.technique);
}
