// Entity extraction for the AI/NLP processing engine.
//
// Real production systems (spaCy, Transformer-based NER) train statistical
// models to recognize entities in free text. Here we use a rule-based
// approach instead — regexes for structured IOCs (CVEs, IPs, hashes, domains)
// plus curated dictionaries of real, well-known malware families, threat
// actor / APT groups, and offensive-security tools drawn from MITRE ATT&CK.
// This is a legitimate, widely-used technique in threat intel tooling (e.g.
// IOC-extraction utilities), and — unlike a statistical model — it's fully
// deterministic, has zero model-download/runtime dependency, and is easy to
// audit and extend.

export type EntityType = "cve" | "ip" | "domain" | "url" | "hash" | "email" | "malware" | "threat_actor" | "tool";

export interface ExtractedEntity {
  type: EntityType;
  value: string;
  /** Character offset of the sentence this entity was found in, for relation extraction. */
  sentenceIndex: number;
}

export interface EntityExtractionResult {
  entities: ExtractedEntity[];
  byType: Record<EntityType, string[]>;
}

// --- Curated dictionaries -----------------------------------------------
// Sourced from well-known public threat intelligence (MITRE ATT&CK software
// & groups, major ransomware/malware trackers). Not exhaustive — extend
// freely as needed.

const MALWARE_FAMILIES = [
  "Emotet", "TrickBot", "Ryuk", "Conti", "LockBit", "REvil", "Sodinokibi", "WannaCry", "NotPetya",
  "Qakbot", "Qbot", "IcedID", "Zeus", "Dridex", "AgentTesla", "RedLine", "BlackCat", "ALPHV", "Clop",
  "Cl0p", "Hive", "BlackBasta", "Akira", "Rhysida", "Maze", "DoppelPaymer", "Egregor", "NetWalker",
  "Ragnar Locker", "DarkSide", "BlackMatter", "Babuk", "Snatch", "Avaddon", "Nefilim", "Medusa",
  "Royal", "Play", "BianLian", "Cactus", "Cuba", "Vidar", "Raccoon Stealer", "FormBook", "Lokibot",
  "NanoCore", "AsyncRAT", "njRAT", "DarkComet", "Remcos", "QuasarRAT", "Gh0st RAT", "PlugX", "Sakula",
  "Winnti", "ShadowPad", "Industroyer", "Triton", "Stuxnet", "Flame", "Duqu", "Regin", "Turla",
  "Havex", "BlackEnergy", "KillDisk", "Olympic Destroyer", "SUNBURST", "Sunburst", "Raindrop",
  "Cobalt Strike", "Metasploit", "Mimikatz", "PowerSploit", "Empire",
];

const THREAT_ACTORS = [
  "APT1", "APT10", "APT19", "APT21", "APT28", "APT29", "APT32", "APT33", "APT34", "APT37", "APT38",
  "APT39", "APT40", "APT41", "Lazarus Group", "Lazarus", "Kimsuky", "Fancy Bear", "Cozy Bear",
  "Sandworm", "Sandworm Team", "Turla Group", "Wizard Spider", "FIN6", "FIN7", "FIN8", "FIN11",
  "Carbanak", "Cobalt Group", "DarkHydrus", "OilRig", "MuddyWater", "Charming Kitten", "APT-C-36",
  "Silence Group", "TA505", "TA542", "Evil Corp", "Indrik Spider", "Scattered Spider", "UNC2452",
  "UNC3944", "UNC1878", "Volt Typhoon", "Salt Typhoon", "Midnight Blizzard", "Star Blizzard",
  "Nobelium", "Hafnium", "Gallium", "Barium", "DarkHotel", "Equation Group", "Shadow Brokers",
  "Anonymous", "LAPSUS$", "Lapsus", "REvil Group", "Conti Group", "TeamTNT",
];

const SECURITY_TOOLS = [
  "Mimikatz", "Cobalt Strike", "PsExec", "PowerShell Empire", "Empire", "BloodHound", "Metasploit",
  "Nmap", "Wireshark", "Burp Suite", "Nessus", "Hydra", "John the Ripper", "Hashcat", "Responder",
  "CrackMapExec", "Impacket", "Rubeus", "SharpHound", "Nishang", "PowerSploit", "LaZagne",
  "ProcDump", "WinRM", "Sysinternals", "AnyDesk", "TeamViewer", "ScreenConnect", "Ngrok", "Rclone",
  "WinSCP", "PuTTY", "Certutil", "BITSAdmin", "WMIC", "PsShell", "PoshC2", "Sliver", "Brute Ratel",
];

function buildDictionaryRegex(names: string[]): RegExp {
  // Longest names first so "Lazarus Group" matches before bare "Lazarus".
  const sorted = [...names].sort((a, b) => b.length - a.length);
  const escaped = sorted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");
}

const MALWARE_RE = buildDictionaryRegex(MALWARE_FAMILIES);
const ACTOR_RE = buildDictionaryRegex(THREAT_ACTORS);
const TOOL_RE = buildDictionaryRegex(SECURITY_TOOLS);

// --- Structured IOC patterns ----------------------------------------------

const CVE_RE = /CVE-\d{4}-\d{4,7}/gi;
const IPV4_RE = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
const HASH_RE = /\b[a-fA-F0-9]{64}\b|\b[a-fA-F0-9]{40}\b|\b[a-fA-F0-9]{32}\b/g;
const EMAIL_RE = /\b[\w.+-]+@[\w-]+\.[a-zA-Z.]{2,}\b/g;
const URL_RE = /\bhttps?:\/\/[^\s"'<>]+/gi;
// Domains: require a real-looking TLD and at least one dot, exclude things
// already captured as part of a URL or email.
const DOMAIN_RE = /\b(?!(?:[\d.]+))[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.(?:com|net|org|io|ru|cn|biz|info|xyz|top|club|onion|gov|edu|co|me|to|cc)\b/gi;

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Extracts security entities from free text — the "entity extraction" stage. */
export function extractEntities(text: string): EntityExtractionResult {
  const sentences = splitSentences(text);
  const entities: ExtractedEntity[] = [];
  const seen = new Set<string>();

  function addAll(type: EntityType, re: RegExp) {
    sentences.forEach((sentence, sentenceIndex) => {
      for (const match of sentence.matchAll(re)) {
        const value = match[0].trim().replace(/[.,;:)]+$/, "");
        const key = `${type}:${value.toLowerCase()}`;
        if (!value || seen.has(key)) continue;
        seen.add(key);
        entities.push({ type, value, sentenceIndex });
      }
    });
  }

  // Order matters: URL/email before domain so we don't double-extract the
  // domain portion of a URL separately in a confusing way (still fine either
  // way, but this keeps output tidy).
  addAll("cve", CVE_RE);
  addAll("url", URL_RE);
  addAll("email", EMAIL_RE);
  addAll("ip", IPV4_RE);
  addAll("hash", HASH_RE);
  addAll("domain", DOMAIN_RE);
  addAll("malware", MALWARE_RE);
  addAll("threat_actor", ACTOR_RE);
  addAll("tool", TOOL_RE);

  const byType = entities.reduce(
    (acc, e) => {
      acc[e.type] = acc[e.type] ?? [];
      if (!acc[e.type].includes(e.value)) acc[e.type].push(e.value);
      return acc;
    },
    {} as Record<EntityType, string[]>,
  );

  return { entities, byType };
}
