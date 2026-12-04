export interface IOC {
  type: string;
  value: string;
}

export interface SimilarIncident {
  incident_id: string;
  title: string;
  similarity: number;
}

export interface Technique {
  id: string;
  name: string;
  /** Present when sourced from the AI/NLP pipeline's real MITRE mapping. */
  tactic?: string;
}

export interface TimelineEvent {
  timestamp: string;
  action: string;
  actor: string;
  details: string;
}

export interface Recommendation {
  technique?: string;
  description?: string;
}

export interface EntityMap {
  cve?: string[];
  ip?: string[];
  domain?: string[];
  url?: string[];
  hash?: string[];
  email?: string[];
  malware?: string[];
  threat_actor?: string[];
  tool?: string[];
}

export interface IncidentRelation {
  subject: string;
  verb: string;
  object: string;
  sentence: string;
}

export interface RiskFactor {
  label: string;
  points: number;
}

export interface RiskAssessmentSummary {
  score?: number;
  riskLevel?: "Critical" | "High" | "Medium" | "Low";
  impact?: "Critical" | "High" | "Medium" | "Low";
  likelihood?: "Critical" | "High" | "Medium" | "Low";
  factors?: RiskFactor[];
}

export interface Incident {
  id: string;
  title: string;
  category: string;
  system: string;
  description: string;
  iocs: IOC[];
  similar_incidents: SimilarIncident[];
  techniques: Technique[];
  risk_score: number;
  severity: "Critical" | "High" | "Medium" | "Low" | "Info";
  status: string;
  reported_by: string;
  created_at: string;
  updated_at?: string;
  recommendations: (string | Recommendation)[];
  timeline: TimelineEvent[];
  assigned_to?: string;
  source?: string;
  reference_url?: string;
  affected_systems?: string;
  priority?: string;
  confidentiality?: string;
  known_ioc_count?: number;
  /** AI/NLP pipeline output — populated on create and by "Run AI Analysis". */
  entities?: { byType: EntityMap; relations: IncidentRelation[] };
  risk_assessment?: RiskAssessmentSummary;
  ai_processed_at?: string | null;
  /** Deterministic 0-100 confidence assigned by the document upload gate. */
  validation_score?: number;
  /** Explainable signals matched by the upload validation gate. */
  indicators?: string[];
}

export interface User {
  id: string;
  username: string;
  /** Salted PBKDF2 digest — never a plaintext password. */
  password_hash: string;
  role: string;
  name: string;
  email: string;
  initials: string;
  avatar?: string;
}


export interface FeedEntry {
  id: string;
  title: string;
  source: string;
  product?: string;
  due: string;
  dateAdded?: string;
  cve?: string;
  description?: string;
  ransomware?: string;
  cwes?: string[];
  url?: string;
  isKev: boolean;
}


export interface Correlation {
  id: string;
  threatSource: string;
  matchedIncident: string;
  incidentId: string;
  mitreTactic: string;
  mitreTacticId: string;
  severity: string;
  confidence: number;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: "alert" | "info" | "warning" | "success";
  read: boolean;
  created_at: string;
}

export interface DashboardStats {
  total: number;
  open: number;
  resolved: number;
  avg_risk: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
}
