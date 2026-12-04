import { validateIncidentReport } from "./report-validation.server.ts";
const pad = " The quick brown fox jumps over the lazy dog while the committee reviewed quarterly budgets and travel plans for the upcoming year.";
const cases: Record<string,[string,string,boolean]> = {
  resume: ["John Doe Resume", "Experienced security engineer with 8 years of experience in firewall configuration, endpoint detection, incident response and vulnerability management. Skills: SOC operations, threat intelligence, mitigation planning, remediation. Worked with Nmap and Wireshark." + pad, false],
  recipe: ["Pasta recipe", "Boil water, add salt, cook the pasta for ten minutes. Meanwhile saute garlic in olive oil, add tomatoes and basil. Serve warm with parmesan cheese and fresh pepper on top." + pad, false],
  vendorMarketing: ["Buy our EDR", "Our endpoint detection platform stops ransomware, malware, phishing and zero-day attack with threat intelligence and incident response. Request a demo today. Pricing starts at $5 per endpoint." + pad, false],
  securityTraining: ["Security awareness policy", "This policy describes how employees should report phishing, avoid malware, and escalate a suspected security incident. Passwords must be rotated; firewall rules are reviewed quarterly." + pad, false],
  realIncident: ["Ransomware at Acme", "On 3 Oct 2026 the SOC team detected LockBit ransomware encrypting files on FS-02. The attacker used Mimikatz for credential theft and lateral movement from 10.0.4.17. Systems were isolated and incident response began; CVE-2024-3400 was the initial access vector." + pad, true],
  plainIncident: ["Customer data leak", "Last Tuesday someone outside the company got into our customer database and copied about forty thousand records. We found out when a journalist emailed us a sample. IT shut the server down and called the police.", true],
  newsRansomware: ["Hospital hit", "A regional hospital was hit by a ransomware attack on Monday, forcing staff to divert ambulances. The attackers demanded payment and the hospital's IT team is working with the FBI to restore systems.", true],
  fiction: ["Hacker novel excerpt", "Chapter 3. The attacker leaned over the keyboard, his breach of the vault imminent. Malware crawled through the pipes of the old castle while the dragon slept. Exploit after exploit, the wizard cast spells." + pad, false],
  keywordStuff: ["spam", "incident breach attack malware ransomware phishing exploit vulnerability compromise backdoor trojan" + pad, false],
};
for (const [k,[t,x,exp]] of Object.entries(cases)) {
  const r = await validateIncidentReport(x,t);
  console.log((r.valid===exp?"OK  ":"FAIL"), k.padEnd(18), "valid="+r.valid, "expected="+exp, "score="+r.signal.score, "kw="+r.signal.keywordMatches.length, "sem="+r.signal.semanticSimilarity?.toFixed?.(2));
}
