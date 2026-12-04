export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      cve_records: {
        Row: {
          created_at: string
          cve_id: string
          cvss: number | null
          cwe: string | null
          description: string
          product: string | null
          published: string | null
          reference_url: string | null
          severity: string
          title: string
          vendor: string | null
          year: number
        }
        Insert: {
          created_at?: string
          cve_id: string
          cvss?: number | null
          cwe?: string | null
          description?: string
          product?: string | null
          published?: string | null
          reference_url?: string | null
          severity?: string
          title?: string
          vendor?: string | null
          year: number
        }
        Update: {
          created_at?: string
          cve_id?: string
          cvss?: number | null
          cwe?: string | null
          description?: string
          product?: string | null
          published?: string | null
          reference_url?: string | null
          severity?: string
          title?: string
          vendor?: string | null
          year?: number
        }
        Relationships: []
      }
      cyber_incidents: {
        Row: {
          affected_systems: string | null
          ai_processed_at: string | null
          assigned_to: string | null
          category: string | null
          confidentiality: string | null
          created_at: string
          description: string
          embedding: string | null
          entities: Json
          id: string
          indicators: Json
          iocs: Json
          known_ioc_count: number
          priority: string | null
          recommendations: Json
          reference_url: string | null
          reported_by: string | null
          risk_assessment: Json
          risk_score: number
          severity: string
          similar_incidents: Json
          source: string | null
          status: string
          system: string | null
          techniques: Json
          timeline: Json
          title: string
          updated_at: string
          validation_score: number | null;
        }
        Insert: {
          affected_systems?: string | null
          ai_processed_at?: string | null
          assigned_to?: string | null
          category?: string | null
          confidentiality?: string | null
          created_at?: string
          description?: string
          embedding?: string | null
          entities?: Json
          id: string
          indicators?: Json
          iocs?: Json
          known_ioc_count?: number
          priority?: string | null
          recommendations?: Json
          reference_url?: string | null
          reported_by?: string | null
          risk_assessment?: Json
          risk_score?: number
          severity?: string
          similar_incidents?: Json
          source?: string | null
          status?: string
          system?: string | null
          techniques?: Json
          timeline?: Json
          title: string
          updated_at?: string
          validation_score?: number | null
        }
        Update: {
          affected_systems?: string | null
          ai_processed_at?: string | null
          assigned_to?: string | null
          category?: string | null
          confidentiality?: string | null
          created_at?: string
          description?: string
          embedding?: string | null
          entities?: Json
          id?: string
          indicators?: Json
          iocs?: Json
          known_ioc_count?: number
          priority?: string | null
          recommendations?: Json
          reference_url?: string | null
          reported_by?: string | null
          risk_assessment?: Json
          risk_score?: number
          severity?: string
          similar_incidents?: Json
          source?: string | null
          status?: string
          system?: string | null
          techniques?: Json
          timeline?: Json
          title?: string
          updated_at?: string
          validation_score?: number | null
        }
        Relationships: []
      }
      rapid7_posts: {
        Row: {
          author: string
          created_at: string
          cves: Json
          cvss: number | null
          mitigation: string
          published: string
          severity: string
          slug: string
          source: string
          summary: string
          tags: Json
          technical: string
          title: string
          url: string
        }
        Insert: {
          author?: string
          created_at?: string
          cves?: Json
          cvss?: number | null
          mitigation?: string
          published?: string
          severity?: string
          slug: string
          source?: string
          summary?: string
          tags?: Json
          technical?: string
          title: string
          url: string
        }
        Update: {
          author?: string
          created_at?: string
          cves?: Json
          cvss?: number | null
          mitigation?: string
          published?: string
          severity?: string
          slug?: string
          source?: string
          summary?: string
          tags?: Json
          technical?: string
          title?: string
          url?: string
        }
        Relationships: []
      }
      playbook_executions: {
        Row: {
          id: string
          incident_id: string
          technique_id: string
          action_id: string
          action_label: string
          status: string
          result: Json
          executed_by: string
          executed_at: string
        }
        Insert: {
          id: string
          incident_id: string
          technique_id: string
          action_id: string
          action_label: string
          status?: string
          result?: Json
          executed_by: string
          executed_at?: string
        }
        Update: {
          id?: string
          incident_id?: string
          technique_id?: string
          action_id?: string
          action_label?: string
          status?: string
          result?: Json
          executed_by?: string
          executed_at?: string
        }
        Relationships: []
      }
      app_notifications: {
        Row: {
          id: string
          title: string
          message: string
          type: string
          read: boolean
          created_at: string
        }
        Insert: {
          id: string
          title: string
          message: string
          type?: string
          read?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          message?: string
          type?: string
          read?: boolean
          created_at?: string
        }
        Relationships: []
      }
      feed_sync_status: {
        Row: {
          last_result: Json
          last_synced_at: string | null
          source: string
          status: string
        }
        Insert: {
          last_result?: Json
          last_synced_at?: string | null
          source: string
          status?: string
        }
        Update: {
          last_result?: Json
          last_synced_at?: string | null
          source?: string
          status?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      match_similar_incidents: {
        Args: {
          query_embedding: string
          exclude_id: string
          match_count?: number
        }
        Returns: {
          id: string
          title: string
          similarity: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
