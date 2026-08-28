export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      award_beneficiaries: {
        Row: {
          award_id: string
          created_at: string
          created_by: string
          entitlement_pkr: number
          group_id: string
          id: string
          participant_id: string
          person_id: string
        }
        Insert: {
          award_id: string
          created_at?: string
          created_by: string
          entitlement_pkr: number
          group_id: string
          id?: string
          participant_id: string
          person_id: string
        }
        Update: {
          award_id?: string
          created_at?: string
          created_by?: string
          entitlement_pkr?: number
          group_id?: string
          id?: string
          participant_id?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "award_beneficiaries_group_id_award_id_fkey"
            columns: ["group_id", "award_id"]
            isOneToOne: false
            referencedRelation: "awards"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "award_beneficiaries_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "award_beneficiaries_group_id_participant_id_fkey"
            columns: ["group_id", "participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "award_beneficiaries_group_id_person_id_fkey"
            columns: ["group_id", "person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      award_positions: {
        Row: {
          award_id: string
          created_at: string
          created_by: string
          cycle_rate_pkr: number
          group_id: string
          id: string
          position_id: string
        }
        Insert: {
          award_id: string
          created_at?: string
          created_by: string
          cycle_rate_pkr: number
          group_id: string
          id?: string
          position_id: string
        }
        Update: {
          award_id?: string
          created_at?: string
          created_by?: string
          cycle_rate_pkr?: number
          group_id?: string
          id?: string
          position_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "award_positions_group_id_award_id_fkey"
            columns: ["group_id", "award_id"]
            isOneToOne: false
            referencedRelation: "awards"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "award_positions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "award_positions_group_id_position_id_fkey"
            columns: ["group_id", "position_id"]
            isOneToOne: false
            referencedRelation: "share_positions"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      awards: {
        Row: {
          confirmed_on: string
          created_at: string
          created_by: string
          cycle_id: string
          group_id: string
          id: string
          notes: string | null
          status: Database["public"]["Enums"]["award_status"]
          total_entitlement_pkr: number
        }
        Insert: {
          confirmed_on: string
          created_at?: string
          created_by: string
          cycle_id: string
          group_id: string
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["award_status"]
          total_entitlement_pkr: number
        }
        Update: {
          confirmed_on?: string
          created_at?: string
          created_by?: string
          cycle_id?: string
          group_id?: string
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["award_status"]
          total_entitlement_pkr?: number
        }
        Relationships: [
          {
            foreignKeyName: "awards_group_id_cycle_id_fkey"
            columns: ["group_id", "cycle_id"]
            isOneToOne: true
            referencedRelation: "cycles"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "awards_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      borrowers: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string
          group_id: string
          id: string
          kind: Database["public"]["Enums"]["borrower_kind"]
          participant_id: string | null
          person_id: string
          updated_at: string
          updated_by: string
          version: number
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          kind: Database["public"]["Enums"]["borrower_kind"]
          participant_id?: string | null
          person_id: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["borrower_kind"]
          participant_id?: string | null
          person_id?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "borrowers_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "borrowers_group_id_participant_id_fkey"
            columns: ["group_id", "participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "borrowers_group_id_person_id_fkey"
            columns: ["group_id", "person_id"]
            isOneToOne: true
            referencedRelation: "people"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      configuration_audit_events: {
        Row: {
          actor_user_id: string
          after_json: Json | null
          before_json: Json | null
          entity_id: string
          entity_table: string
          event_type: string
          group_id: string
          id: string
          occurred_at: string
          reason: string | null
          request_id: string
        }
        Insert: {
          actor_user_id: string
          after_json?: Json | null
          before_json?: Json | null
          entity_id: string
          entity_table: string
          event_type: string
          group_id: string
          id?: string
          occurred_at?: string
          reason?: string | null
          request_id: string
        }
        Update: {
          actor_user_id?: string
          after_json?: Json | null
          before_json?: Json | null
          entity_id?: string
          entity_table?: string
          event_type?: string
          group_id?: string
          id?: string
          occurred_at?: string
          reason?: string | null
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "configuration_audit_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      contribution_allocations: {
        Row: {
          allocation_order: number
          amount_pkr: number
          contribution_id: string
          created_at: string
          created_by: string
          cycle_id: string
          group_id: string
          id: string
          obligation_snapshot_id: string
          position_id: string
        }
        Insert: {
          allocation_order: number
          amount_pkr: number
          contribution_id: string
          created_at?: string
          created_by: string
          cycle_id: string
          group_id: string
          id?: string
          obligation_snapshot_id: string
          position_id: string
        }
        Update: {
          allocation_order?: number
          amount_pkr?: number
          contribution_id?: string
          created_at?: string
          created_by?: string
          cycle_id?: string
          group_id?: string
          id?: string
          obligation_snapshot_id?: string
          position_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contribution_allocations_group_id_contribution_id_fkey"
            columns: ["group_id", "contribution_id"]
            isOneToOne: false
            referencedRelation: "contributions"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "contribution_allocations_group_id_cycle_id_fkey"
            columns: ["group_id", "cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "contribution_allocations_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contribution_allocations_group_id_obligation_snapshot_id_fkey"
            columns: ["group_id", "obligation_snapshot_id"]
            isOneToOne: false
            referencedRelation: "cycle_obligation_progress"
            referencedColumns: ["group_id", "snapshot_id"]
          },
          {
            foreignKeyName: "contribution_allocations_group_id_obligation_snapshot_id_fkey"
            columns: ["group_id", "obligation_snapshot_id"]
            isOneToOne: false
            referencedRelation: "cycle_obligation_snapshots"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "contribution_allocations_group_id_position_id_fkey"
            columns: ["group_id", "position_id"]
            isOneToOne: false
            referencedRelation: "share_positions"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      contributions: {
        Row: {
          amount_pkr: number
          created_at: string
          created_by: string
          cutover_batch_id: string | null
          group_id: string
          id: string
          ledger_entry_id: string
          notes: string | null
          participant_id: string
          reference: string | null
          transaction_date: string
        }
        Insert: {
          amount_pkr: number
          created_at?: string
          created_by: string
          cutover_batch_id?: string | null
          group_id: string
          id?: string
          ledger_entry_id: string
          notes?: string | null
          participant_id: string
          reference?: string | null
          transaction_date: string
        }
        Update: {
          amount_pkr?: number
          created_at?: string
          created_by?: string
          cutover_batch_id?: string | null
          group_id?: string
          id?: string
          ledger_entry_id?: string
          notes?: string | null
          participant_id?: string
          reference?: string | null
          transaction_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "contributions_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "activated_cutover_summary"
            referencedColumns: ["group_id", "batch_id"]
          },
          {
            foreignKeyName: "contributions_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "cutover_batches"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "contributions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contributions_group_id_participant_id_fkey"
            columns: ["group_id", "participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "contributions_ledger_entry_fk"
            columns: ["group_id", "ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      cutover_batches: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          as_of_date: string
          computed_cash_pkr: number | null
          created_at: string
          created_by: string
          declared_physical_cash_pkr: number
          group_id: string
          id: string
          input_hash: string | null
          status: Database["public"]["Enums"]["cutover_status"]
          updated_at: string
          updated_by: string
          validated_at: string | null
          validated_by: string | null
          validation_report: Json | null
          version: number
        }
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          as_of_date: string
          computed_cash_pkr?: number | null
          created_at?: string
          created_by: string
          declared_physical_cash_pkr: number
          group_id: string
          id?: string
          input_hash?: string | null
          status?: Database["public"]["Enums"]["cutover_status"]
          updated_at?: string
          updated_by: string
          validated_at?: string | null
          validated_by?: string | null
          validation_report?: Json | null
          version?: number
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          as_of_date?: string
          computed_cash_pkr?: number | null
          created_at?: string
          created_by?: string
          declared_physical_cash_pkr?: number
          group_id?: string
          id?: string
          input_hash?: string | null
          status?: Database["public"]["Enums"]["cutover_status"]
          updated_at?: string
          updated_by?: string
          validated_at?: string | null
          validated_by?: string | null
          validation_report?: Json | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cutover_batches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: true
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      cutover_lines: {
        Row: {
          amount_pkr: number
          award_beneficiary_id: string | null
          award_id: string | null
          batch_id: string
          borrower_id: string | null
          created_at: string
          created_by: string
          effective_date: string
          group_id: string
          id: string
          kind: Database["public"]["Enums"]["cutover_line_kind"]
          line_no: number
          loan_id: string | null
          metadata: Json
          participant_id: string | null
          source_reference: string | null
          updated_at: string
          updated_by: string
        }
        Insert: {
          amount_pkr: number
          award_beneficiary_id?: string | null
          award_id?: string | null
          batch_id: string
          borrower_id?: string | null
          created_at?: string
          created_by: string
          effective_date: string
          group_id: string
          id?: string
          kind: Database["public"]["Enums"]["cutover_line_kind"]
          line_no: number
          loan_id?: string | null
          metadata?: Json
          participant_id?: string | null
          source_reference?: string | null
          updated_at?: string
          updated_by: string
        }
        Update: {
          amount_pkr?: number
          award_beneficiary_id?: string | null
          award_id?: string | null
          batch_id?: string
          borrower_id?: string | null
          created_at?: string
          created_by?: string
          effective_date?: string
          group_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["cutover_line_kind"]
          line_no?: number
          loan_id?: string | null
          metadata?: Json
          participant_id?: string | null
          source_reference?: string | null
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "cutover_lines_group_id_award_beneficiary_id_fkey"
            columns: ["group_id", "award_beneficiary_id"]
            isOneToOne: false
            referencedRelation: "award_beneficiaries"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cutover_lines_group_id_award_id_fkey"
            columns: ["group_id", "award_id"]
            isOneToOne: false
            referencedRelation: "awards"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cutover_lines_group_id_batch_id_fkey"
            columns: ["group_id", "batch_id"]
            isOneToOne: false
            referencedRelation: "activated_cutover_summary"
            referencedColumns: ["group_id", "batch_id"]
          },
          {
            foreignKeyName: "cutover_lines_group_id_batch_id_fkey"
            columns: ["group_id", "batch_id"]
            isOneToOne: false
            referencedRelation: "cutover_batches"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cutover_lines_group_id_borrower_id_fkey"
            columns: ["group_id", "borrower_id"]
            isOneToOne: false
            referencedRelation: "borrowers"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cutover_lines_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cutover_lines_group_id_loan_id_fkey"
            columns: ["group_id", "loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cutover_lines_group_id_participant_id_fkey"
            columns: ["group_id", "participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      cycle_obligation_snapshots: {
        Row: {
          created_at: string
          created_by: string
          cycle_id: string
          daily_rate_pkr: number
          group_id: string
          id: string
          obligation_pkr: number
          ownership_period_id: string
          participant_id: string
          position_id: string
          rate_period_id: string
          state: Database["public"]["Enums"]["obligation_snapshot_state"]
        }
        Insert: {
          created_at?: string
          created_by: string
          cycle_id: string
          daily_rate_pkr: number
          group_id: string
          id?: string
          obligation_pkr: number
          ownership_period_id: string
          participant_id: string
          position_id: string
          rate_period_id: string
          state?: Database["public"]["Enums"]["obligation_snapshot_state"]
        }
        Update: {
          created_at?: string
          created_by?: string
          cycle_id?: string
          daily_rate_pkr?: number
          group_id?: string
          id?: string
          obligation_pkr?: number
          ownership_period_id?: string
          participant_id?: string
          position_id?: string
          rate_period_id?: string
          state?: Database["public"]["Enums"]["obligation_snapshot_state"]
        }
        Relationships: [
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_cycle_id_fkey"
            columns: ["group_id", "cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_ownership_period_id_fkey"
            columns: ["group_id", "ownership_period_id"]
            isOneToOne: false
            referencedRelation: "share_ownership_periods"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_participant_id_fkey"
            columns: ["group_id", "participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_position_id_fkey"
            columns: ["group_id", "position_id"]
            isOneToOne: false
            referencedRelation: "share_positions"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_rate_period_id_fkey"
            columns: ["group_id", "rate_period_id"]
            isOneToOne: false
            referencedRelation: "position_rate_periods"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      cycles: {
        Row: {
          activated_at: string | null
          closed_at: string | null
          created_at: string
          created_by: string
          cycle_no: number
          end_date: string
          group_id: string
          id: string
          start_date: string
          status: Database["public"]["Enums"]["cycle_status"]
          updated_at: string
          updated_by: string
          version: number
        }
        Insert: {
          activated_at?: string | null
          closed_at?: string | null
          created_at?: string
          created_by: string
          cycle_no: number
          end_date: string
          group_id: string
          id?: string
          start_date: string
          status?: Database["public"]["Enums"]["cycle_status"]
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          activated_at?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string
          cycle_no?: number
          end_date?: string
          group_id?: string
          id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["cycle_status"]
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cycles_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_memberships: {
        Row: {
          created_at: string
          created_by: string
          group_id: string
          id: string
          invited_by: string | null
          is_active: boolean
          joined_at: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string
          user_id: string
          version: number
        }
        Insert: {
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          invited_by?: string | null
          is_active?: boolean
          joined_at?: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by: string
          user_id: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          invited_by?: string | null
          is_active?: boolean
          joined_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_memberships_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_memberships_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      idempotency_records: {
        Row: {
          actor_user_id: string
          completed_at: string | null
          error_code: string | null
          expires_at: string
          group_id: string
          id: string
          key: string
          operation: string
          request_hash: string
          response_json: Json | null
          started_at: string
          status: Database["public"]["Enums"]["idempotency_status"]
        }
        Insert: {
          actor_user_id: string
          completed_at?: string | null
          error_code?: string | null
          expires_at: string
          group_id: string
          id?: string
          key: string
          operation: string
          request_hash: string
          response_json?: Json | null
          started_at?: string
          status: Database["public"]["Enums"]["idempotency_status"]
        }
        Update: {
          actor_user_id?: string
          completed_at?: string | null
          error_code?: string | null
          expires_at?: string
          group_id?: string
          id?: string
          key?: string
          operation?: string
          request_hash?: string
          response_json?: Json | null
          started_at?: string
          status?: Database["public"]["Enums"]["idempotency_status"]
        }
        Relationships: [
          {
            foreignKeyName: "idempotency_records_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      kameti_groups: {
        Row: {
          activated_at: string | null
          archived_at: string | null
          business_timezone: string
          created_at: string
          created_by: string
          cutover_ready_at: string | null
          cycle_count: number
          full_share_daily_pkr: number
          id: string
          name: string
          status: Database["public"]["Enums"]["group_status"]
          updated_at: string
          updated_by: string
          version: number
        }
        Insert: {
          activated_at?: string | null
          archived_at?: string | null
          business_timezone?: string
          created_at?: string
          created_by: string
          cutover_ready_at?: string | null
          cycle_count: number
          full_share_daily_pkr: number
          id?: string
          name: string
          status?: Database["public"]["Enums"]["group_status"]
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          activated_at?: string | null
          archived_at?: string | null
          business_timezone?: string
          created_at?: string
          created_by?: string
          cutover_ready_at?: string | null
          cycle_count?: number
          full_share_daily_pkr?: number
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["group_status"]
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: []
      }
      ledger_entries: {
        Row: {
          amount_pkr: number
          contribution_id: string | null
          created_at: string
          created_by: string
          cutover_batch_id: string | null
          description: string
          direction: Database["public"]["Enums"]["money_direction"]
          entry_no: number
          group_id: string
          id: string
          idempotency_key: string
          kind: Database["public"]["Enums"]["ledger_kind"]
          loan_id: string | null
          loan_repayment_id: string | null
          other_transaction_id: string | null
          payout_id: string | null
          reversal_id: string | null
          transaction_date: string
        }
        Insert: {
          amount_pkr: number
          contribution_id?: string | null
          created_at?: string
          created_by: string
          cutover_batch_id?: string | null
          description: string
          direction: Database["public"]["Enums"]["money_direction"]
          entry_no?: number
          group_id: string
          id?: string
          idempotency_key: string
          kind: Database["public"]["Enums"]["ledger_kind"]
          loan_id?: string | null
          loan_repayment_id?: string | null
          other_transaction_id?: string | null
          payout_id?: string | null
          reversal_id?: string | null
          transaction_date: string
        }
        Update: {
          amount_pkr?: number
          contribution_id?: string | null
          created_at?: string
          created_by?: string
          cutover_batch_id?: string | null
          description?: string
          direction?: Database["public"]["Enums"]["money_direction"]
          entry_no?: number
          group_id?: string
          id?: string
          idempotency_key?: string
          kind?: Database["public"]["Enums"]["ledger_kind"]
          loan_id?: string | null
          loan_repayment_id?: string | null
          other_transaction_id?: string | null
          payout_id?: string | null
          reversal_id?: string | null
          transaction_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_contribution_fk"
            columns: ["group_id", "contribution_id"]
            isOneToOne: false
            referencedRelation: "contributions"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "ledger_entries_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "activated_cutover_summary"
            referencedColumns: ["group_id", "batch_id"]
          },
          {
            foreignKeyName: "ledger_entries_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "cutover_batches"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "ledger_entries_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_loan_fk"
            columns: ["group_id", "loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "ledger_entries_loan_repayment_fk"
            columns: ["group_id", "loan_repayment_id"]
            isOneToOne: false
            referencedRelation: "loan_repayments"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "ledger_entries_other_transaction_fk"
            columns: ["group_id", "other_transaction_id"]
            isOneToOne: false
            referencedRelation: "other_transactions"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "ledger_entries_payout_fk"
            columns: ["group_id", "payout_id"]
            isOneToOne: false
            referencedRelation: "payouts"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "ledger_entries_reversal_fk"
            columns: ["reversal_id"]
            isOneToOne: false
            referencedRelation: "ledger_reversals"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_reversals: {
        Row: {
          created_at: string
          created_by: string
          group_id: string
          id: string
          original_entry_id: string
          reason: string
          replacement_idempotency_key: string | null
          reversal_entry_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          original_entry_id: string
          reason: string
          replacement_idempotency_key?: string | null
          reversal_entry_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          original_entry_id?: string
          reason?: string
          replacement_idempotency_key?: string | null
          reversal_entry_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_reversals_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_reversals_original_entry_fk"
            columns: ["group_id", "original_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "ledger_reversals_reversal_entry_fk"
            columns: ["group_id", "reversal_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      loan_repayments: {
        Row: {
          amount_pkr: number
          created_at: string
          created_by: string
          cutover_batch_id: string | null
          group_id: string
          id: string
          ledger_entry_id: string
          loan_id: string
          notes: string | null
          reference: string | null
          transaction_date: string
        }
        Insert: {
          amount_pkr: number
          created_at?: string
          created_by: string
          cutover_batch_id?: string | null
          group_id: string
          id?: string
          ledger_entry_id: string
          loan_id: string
          notes?: string | null
          reference?: string | null
          transaction_date: string
        }
        Update: {
          amount_pkr?: number
          created_at?: string
          created_by?: string
          cutover_batch_id?: string | null
          group_id?: string
          id?: string
          ledger_entry_id?: string
          loan_id?: string
          notes?: string | null
          reference?: string | null
          transaction_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_repayments_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_repayments_group_id_loan_id_fkey"
            columns: ["group_id", "loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "loan_repayments_ledger_entry_fk"
            columns: ["group_id", "ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      loans: {
        Row: {
          borrower_id: string
          created_at: string
          created_by: string
          cutover_batch_id: string | null
          disbursed_on: string
          group_id: string
          id: string
          ledger_entry_id: string
          loan_number: string
          notes: string | null
          principal_pkr: number
          status: Database["public"]["Enums"]["loan_status"]
        }
        Insert: {
          borrower_id: string
          created_at?: string
          created_by: string
          cutover_batch_id?: string | null
          disbursed_on: string
          group_id: string
          id?: string
          ledger_entry_id: string
          loan_number: string
          notes?: string | null
          principal_pkr: number
          status?: Database["public"]["Enums"]["loan_status"]
        }
        Update: {
          borrower_id?: string
          created_at?: string
          created_by?: string
          cutover_batch_id?: string | null
          disbursed_on?: string
          group_id?: string
          id?: string
          ledger_entry_id?: string
          loan_number?: string
          notes?: string | null
          principal_pkr?: number
          status?: Database["public"]["Enums"]["loan_status"]
        }
        Relationships: [
          {
            foreignKeyName: "loans_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "activated_cutover_summary"
            referencedColumns: ["group_id", "batch_id"]
          },
          {
            foreignKeyName: "loans_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "cutover_batches"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "loans_group_id_borrower_id_fkey"
            columns: ["group_id", "borrower_id"]
            isOneToOne: false
            referencedRelation: "borrowers"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "loans_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loans_ledger_entry_fk"
            columns: ["group_id", "ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      other_transactions: {
        Row: {
          amount_pkr: number
          created_at: string
          created_by: string
          group_id: string
          id: string
          kind: Database["public"]["Enums"]["other_money_kind"]
          ledger_entry_id: string
          reason: string
          reference: string | null
          transaction_date: string
        }
        Insert: {
          amount_pkr: number
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          kind: Database["public"]["Enums"]["other_money_kind"]
          ledger_entry_id: string
          reason: string
          reference?: string | null
          transaction_date: string
        }
        Update: {
          amount_pkr?: number
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["other_money_kind"]
          ledger_entry_id?: string
          reason?: string
          reference?: string | null
          transaction_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "other_transactions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "other_transactions_ledger_entry_fk"
            columns: ["group_id", "ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      participants: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string
          enrolled_from_cycle_no: number
          group_id: string
          id: string
          participant_number: string
          person_id: string
          updated_at: string
          updated_by: string
          version: number
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by: string
          enrolled_from_cycle_no: number
          group_id: string
          id?: string
          participant_number: string
          person_id: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string
          enrolled_from_cycle_no?: number
          group_id?: string
          id?: string
          participant_number?: string
          person_id?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "participants_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "participants_group_id_person_id_fkey"
            columns: ["group_id", "person_id"]
            isOneToOne: true
            referencedRelation: "people"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount_pkr: number
          award_beneficiary_id: string
          created_at: string
          created_by: string
          cutover_batch_id: string | null
          group_id: string
          id: string
          ledger_entry_id: string
          notes: string | null
          reference: string | null
          transaction_date: string
        }
        Insert: {
          amount_pkr: number
          award_beneficiary_id: string
          created_at?: string
          created_by: string
          cutover_batch_id?: string | null
          group_id: string
          id?: string
          ledger_entry_id: string
          notes?: string | null
          reference?: string | null
          transaction_date: string
        }
        Update: {
          amount_pkr?: number
          award_beneficiary_id?: string
          created_at?: string
          created_by?: string
          cutover_batch_id?: string | null
          group_id?: string
          id?: string
          ledger_entry_id?: string
          notes?: string | null
          reference?: string | null
          transaction_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "activated_cutover_summary"
            referencedColumns: ["group_id", "batch_id"]
          },
          {
            foreignKeyName: "payouts_cutover_batch_fk"
            columns: ["group_id", "cutover_batch_id"]
            isOneToOne: false
            referencedRelation: "cutover_batches"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "payouts_group_id_award_beneficiary_id_fkey"
            columns: ["group_id", "award_beneficiary_id"]
            isOneToOne: false
            referencedRelation: "award_beneficiaries"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "payouts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_ledger_entry_fk"
            columns: ["group_id", "ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      people: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string
          display_name: string
          group_id: string
          id: string
          notes: string | null
          phone_e164: string | null
          updated_at: string
          updated_by: string
          version: number
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by: string
          display_name: string
          group_id: string
          id?: string
          notes?: string | null
          phone_e164?: string | null
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string
          display_name?: string
          group_id?: string
          id?: string
          notes?: string | null
          phone_e164?: string | null
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "people_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      position_rate_periods: {
        Row: {
          created_at: string
          created_by: string
          daily_rate_pkr: number
          from_cycle_no: number
          group_id: string
          id: string
          position_id: string
          reason: string
          to_cycle_no: number | null
        }
        Insert: {
          created_at?: string
          created_by: string
          daily_rate_pkr: number
          from_cycle_no: number
          group_id: string
          id?: string
          position_id: string
          reason: string
          to_cycle_no?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string
          daily_rate_pkr?: number
          from_cycle_no?: number
          group_id?: string
          id?: string
          position_id?: string
          reason?: string
          to_cycle_no?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "position_rate_periods_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "position_rate_periods_group_id_position_id_fkey"
            columns: ["group_id", "position_id"]
            isOneToOne: false
            referencedRelation: "share_positions"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          is_platform_disabled: boolean
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name: string
          id: string
          is_platform_disabled?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          is_platform_disabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      share_ownership_periods: {
        Row: {
          created_at: string
          created_by: string
          from_cycle_no: number
          group_id: string
          id: string
          participant_id: string
          position_id: string
          to_cycle_no: number | null
          transfer_reason: string
        }
        Insert: {
          created_at?: string
          created_by: string
          from_cycle_no: number
          group_id: string
          id?: string
          participant_id: string
          position_id: string
          to_cycle_no?: number | null
          transfer_reason: string
        }
        Update: {
          created_at?: string
          created_by?: string
          from_cycle_no?: number
          group_id?: string
          id?: string
          participant_id?: string
          position_id?: string
          to_cycle_no?: number | null
          transfer_reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_ownership_periods_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_ownership_periods_group_id_participant_id_fkey"
            columns: ["group_id", "participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "share_ownership_periods_group_id_position_id_fkey"
            columns: ["group_id", "position_id"]
            isOneToOne: false
            referencedRelation: "share_positions"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      share_positions: {
        Row: {
          archived_at: string | null
          awarded_cycle_id: string | null
          created_at: string
          created_by: string
          group_id: string
          id: string
          initial_owner_participant_id: string
          position_code: string
          starts_cycle_no: number
          status: Database["public"]["Enums"]["position_status"]
          updated_at: string
          updated_by: string
          version: number
        }
        Insert: {
          archived_at?: string | null
          awarded_cycle_id?: string | null
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          initial_owner_participant_id: string
          position_code: string
          starts_cycle_no: number
          status?: Database["public"]["Enums"]["position_status"]
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          archived_at?: string | null
          awarded_cycle_id?: string | null
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          initial_owner_participant_id?: string
          position_code?: string
          starts_cycle_no?: number
          status?: Database["public"]["Enums"]["position_status"]
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "share_positions_group_id_awarded_cycle_id_fkey"
            columns: ["group_id", "awarded_cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "share_positions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_positions_group_id_initial_owner_participant_id_fkey"
            columns: ["group_id", "initial_owner_participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
    }
    Views: {
      activated_cutover_summary: {
        Row: {
          activated_at: string | null
          as_of_date: string | null
          batch_id: string | null
          computed_cash_pkr: number | null
          declared_physical_cash_pkr: number | null
          group_id: string | null
          validation_report: Json | null
        }
        Insert: {
          activated_at?: string | null
          as_of_date?: string | null
          batch_id?: string | null
          computed_cash_pkr?: number | null
          declared_physical_cash_pkr?: number | null
          group_id?: string | null
          validation_report?: Json | null
        }
        Update: {
          activated_at?: string | null
          as_of_date?: string | null
          batch_id?: string | null
          computed_cash_pkr?: number | null
          declared_physical_cash_pkr?: number | null
          group_id?: string | null
          validation_report?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "cutover_batches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: true
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      cycle_obligation_progress: {
        Row: {
          ahead_pkr: number | null
          allocated_pkr: number | null
          behind_pkr: number | null
          cycle_id: string | null
          cycle_no: number | null
          daily_rate_pkr: number | null
          end_date: string | null
          expected_by_today_pkr: number | null
          group_id: string | null
          obligation_pkr: number | null
          participant_id: string | null
          position_code: string | null
          position_id: string | null
          snapshot_id: string | null
          start_date: string | null
          state: Database["public"]["Enums"]["obligation_snapshot_state"] | null
          unpaid_pkr: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_cycle_id_fkey"
            columns: ["group_id", "cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_participant_id_fkey"
            columns: ["group_id", "participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["group_id", "id"]
          },
          {
            foreignKeyName: "cycle_obligation_snapshots_group_id_position_id_fkey"
            columns: ["group_id", "position_id"]
            isOneToOne: false
            referencedRelation: "share_positions"
            referencedColumns: ["group_id", "id"]
          },
        ]
      }
      reconciliation_summary: {
        Row: {
          cash_pkr: number | null
          equation_difference_pkr: number | null
          group_id: string | null
          incoming_pkr: number | null
          outgoing_pkr: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "kameti_groups"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      authorize_invite: { Args: { p_group_id: string }; Returns: Json }
      get_cash_as_of: {
        Args: { p_as_of_date: string; p_group_id: string }
        Returns: {
          cash_pkr: number
          incoming_pkr: number
          outgoing_pkr: number
        }[]
      }
      get_command_status: {
        Args: {
          p_group_id: string
          p_idempotency_key: string
          p_operation: string
        }
        Returns: Json
      }
      get_current_cash: {
        Args: { p_group_id: string }
        Returns: {
          cash_pkr: number
          incoming_pkr: number
          outgoing_pkr: number
        }[]
      }
      get_cycle_collection: {
        Args: { p_cycle_id: string; p_group_id: string }
        Returns: Json
      }
      get_group_members: {
        Args: { p_group_id: string }
        Returns: {
          display_name: string
          is_active: boolean
          joined_at: string
          membership_id: string
          membership_role: Database["public"]["Enums"]["app_role"]
          membership_version: number
          user_id: string
        }[]
      }
      get_ledger: {
        Args: {
          p_cursor_date?: string
          p_cursor_entry_no?: number
          p_from_date: string
          p_group_id: string
          p_kinds?: Database["public"]["Enums"]["ledger_kind"][]
          p_limit?: number
          p_to_date: string
        }
        Returns: {
          amount_pkr: number
          contribution_id: string
          created_at: string
          cutover_batch_id: string
          description: string
          direction: Database["public"]["Enums"]["money_direction"]
          entry_id: string
          entry_no: number
          kind: Database["public"]["Enums"]["ledger_kind"]
          loan_id: string
          loan_repayment_id: string
          other_transaction_id: string
          payout_id: string
          reversal_id: string
          transaction_date: string
        }[]
      }
      get_my_memberships: {
        Args: never
        Returns: {
          group_id: string
          group_name: string
          group_status: Database["public"]["Enums"]["group_status"]
          membership_id: string
          membership_role: Database["public"]["Enums"]["app_role"]
          membership_version: number
        }[]
      }
      get_participant_progress: {
        Args: {
          p_as_of_date: string
          p_group_id: string
          p_participant_id: string
        }
        Returns: Json
      }
      get_period_report: {
        Args: { p_from_date: string; p_group_id: string; p_to_date: string }
        Returns: Json
      }
      get_reconciliation: {
        Args: { p_as_of_date: string; p_group_id: string }
        Returns: Json
      }
      get_today_activity: {
        Args: { p_business_date?: string; p_group_id: string }
        Returns: {
          amount_pkr: number
          created_at: string
          description: string
          direction: Database["public"]["Enums"]["money_direction"]
          entry_id: string
          entry_no: number
          kind: Database["public"]["Enums"]["ledger_kind"]
          transaction_date: string
        }[]
      }
      rpc_accept_invitation: { Args: { p_token: string }; Returns: Json }
      rpc_activate_cutover: {
        Args: {
          p_batch_id: string
          p_expected_version: number
          p_group_id: string
          p_idempotency_key: string
          p_input_hash: string
        }
        Returns: Json
      }
      rpc_activate_cycle: {
        Args: {
          p_cycle_id: string
          p_group_id: string
          p_idempotency_key: string
        }
        Returns: Json
      }
      rpc_add_share_position: {
        Args: {
          p_daily_rate_pkr: number
          p_group_id: string
          p_idempotency_key: string
          p_participant_id: string
          p_position_code: string
          p_reason: string
          p_starts_cycle_no: number
        }
        Returns: Json
      }
      rpc_close_cycle: {
        Args: {
          p_closed_on: string
          p_cycle_id: string
          p_group_id: string
          p_idempotency_key: string
        }
        Returns: Json
      }
      rpc_confirm_award: {
        Args: {
          p_confirmed_on: string
          p_cycle_id: string
          p_group_id: string
          p_idempotency_key: string
          p_notes: string
          p_position_ids: string[]
        }
        Returns: Json
      }
      rpc_create_borrower: {
        Args: {
          p_display_name: string
          p_group_id: string
          p_idempotency_key: string
          p_kind: Database["public"]["Enums"]["borrower_kind"]
          p_notes: string
          p_participant_id: string
          p_phone_e164: string
        }
        Returns: Json
      }
      rpc_create_cutover_draft: {
        Args: {
          p_as_of_date: string
          p_declared_physical_cash_pkr: number
          p_group_id: string
          p_idempotency_key: string
        }
        Returns: Json
      }
      rpc_create_cycle: {
        Args: {
          p_cycle_no: number
          p_end_date: string
          p_group_id: string
          p_idempotency_key: string
          p_start_date: string
        }
        Returns: Json
      }
      rpc_create_group: {
        Args: {
          p_cycle_count: number
          p_full_share_daily_pkr: number
          p_idempotency_key: string
          p_name: string
        }
        Returns: Json
      }
      rpc_create_participant: {
        Args: {
          p_display_name: string
          p_enrolled_from_cycle_no: number
          p_group_id: string
          p_idempotency_key: string
          p_initial_positions: Json
          p_participant_number: string
          p_phone_e164: string
        }
        Returns: Json
      }
      rpc_delete_cutover_line: {
        Args: {
          p_batch_id: string
          p_expected_batch_version: number
          p_group_id: string
          p_idempotency_key: string
          p_line_id: string
        }
        Returns: Json
      }
      rpc_issue_loan: {
        Args: {
          p_borrower_id: string
          p_disbursed_on: string
          p_group_id: string
          p_idempotency_key: string
          p_loan_number: string
          p_notes: string
          p_principal_pkr: number
        }
        Returns: Json
      }
      rpc_preview_contribution_allocation: {
        Args: {
          p_amount_pkr: number
          p_group_id: string
          p_participant_id: string
        }
        Returns: Json
      }
      rpc_record_contribution: {
        Args: {
          p_amount_pkr: number
          p_group_id: string
          p_idempotency_key: string
          p_notes: string
          p_participant_id: string
          p_reference: string
          p_transaction_date: string
        }
        Returns: Json
      }
      rpc_record_loan_repayment: {
        Args: {
          p_amount_pkr: number
          p_group_id: string
          p_idempotency_key: string
          p_loan_id: string
          p_notes: string
          p_reference: string
          p_transaction_date: string
        }
        Returns: Json
      }
      rpc_record_other_money: {
        Args: {
          p_amount_pkr: number
          p_group_id: string
          p_idempotency_key: string
          p_kind: Database["public"]["Enums"]["other_money_kind"]
          p_reason: string
          p_reference: string
          p_transaction_date: string
        }
        Returns: Json
      }
      rpc_record_payout: {
        Args: {
          p_amount_pkr: number
          p_award_beneficiary_id: string
          p_group_id: string
          p_idempotency_key: string
          p_notes: string
          p_reference: string
          p_transaction_date: string
        }
        Returns: Json
      }
      rpc_reverse_financial_entry: {
        Args: {
          p_group_id: string
          p_idempotency_key: string
          p_original_ledger_entry_id: string
          p_reason: string
          p_replacement: Json
          p_reversal_date: string
        }
        Returns: Json
      }
      rpc_schedule_position_rate: {
        Args: {
          p_effective_cycle_no: number
          p_group_id: string
          p_idempotency_key: string
          p_new_daily_rate_pkr: number
          p_position_id: string
          p_reason: string
        }
        Returns: Json
      }
      rpc_transfer_share_position: {
        Args: {
          p_effective_cycle_no: number
          p_group_id: string
          p_idempotency_key: string
          p_position_id: string
          p_reason: string
          p_to_participant_id: string
        }
        Returns: Json
      }
      rpc_update_draft_cycle: {
        Args: {
          p_cycle_id: string
          p_end_date: string
          p_expected_version: number
          p_group_id: string
          p_idempotency_key: string
          p_start_date: string
        }
        Returns: Json
      }
      rpc_update_membership: {
        Args: {
          p_expected_version: number
          p_group_id: string
          p_idempotency_key: string
          p_is_active: boolean
          p_membership_id: string
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: Json
      }
      rpc_update_person: {
        Args: {
          p_display_name: string
          p_expected_version: number
          p_group_id: string
          p_idempotency_key: string
          p_notes: string
          p_person_id: string
          p_phone_e164: string
        }
        Returns: Json
      }
      rpc_update_profile_display_name: {
        Args: { p_display_name: string }
        Returns: Json
      }
      rpc_upsert_cutover_line: {
        Args: {
          p_amount_pkr: number
          p_batch_id: string
          p_effective_date: string
          p_expected_batch_version: number
          p_group_id: string
          p_idempotency_key: string
          p_line_id: string
          p_line_kind: Database["public"]["Enums"]["cutover_line_kind"]
          p_metadata: Json
          p_participant_id: string
          p_source_reference: string
        }
        Returns: Json
      }
      rpc_validate_cutover: {
        Args: {
          p_batch_id: string
          p_expected_version: number
          p_group_id: string
          p_idempotency_key: string
        }
        Returns: Json
      }
      service_cancel_pending_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      service_create_pending_invitation: {
        Args: {
          p_display_name: string
          p_email_hash: string
          p_expires_at: string
          p_group_id: string
          p_invitation_id: string
          p_invited_by: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_token_hash: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "operator"
      award_status: "pending" | "partial" | "paid"
      borrower_kind: "participant" | "external"
      cutover_line_kind:
        | "participant_contribution"
        | "historical_award"
        | "historical_payout"
        | "loan_outstanding"
        | "historical_other_income"
        | "historical_other_expense"
      cutover_status: "draft" | "validated" | "activated" | "cancelled"
      cycle_status: "planned" | "active" | "closed" | "cancelled"
      group_status: "draft" | "cutover_ready" | "active" | "archived"
      idempotency_status: "processing" | "succeeded" | "failed"
      invitation_status: "pending" | "accepted" | "cancelled" | "expired"
      ledger_kind:
        | "contribution"
        | "loan_disbursement"
        | "loan_repayment"
        | "award_payout"
        | "other_income"
        | "other_expense"
        | "cutover_cash"
        | "reversal"
      loan_status: "open" | "partial" | "repaid"
      money_direction: "in" | "out"
      obligation_snapshot_state: "planned" | "frozen"
      other_money_kind: "income" | "expense"
      position_status:
        | "scheduled"
        | "active"
        | "awarded"
        | "retired"
        | "cancelled"
        | "completed"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["admin", "operator"],
      award_status: ["pending", "partial", "paid"],
      borrower_kind: ["participant", "external"],
      cutover_line_kind: [
        "participant_contribution",
        "historical_award",
        "historical_payout",
        "loan_outstanding",
        "historical_other_income",
        "historical_other_expense",
      ],
      cutover_status: ["draft", "validated", "activated", "cancelled"],
      cycle_status: ["planned", "active", "closed", "cancelled"],
      group_status: ["draft", "cutover_ready", "active", "archived"],
      idempotency_status: ["processing", "succeeded", "failed"],
      invitation_status: ["pending", "accepted", "cancelled", "expired"],
      ledger_kind: [
        "contribution",
        "loan_disbursement",
        "loan_repayment",
        "award_payout",
        "other_income",
        "other_expense",
        "cutover_cash",
        "reversal",
      ],
      loan_status: ["open", "partial", "repaid"],
      money_direction: ["in", "out"],
      obligation_snapshot_state: ["planned", "frozen"],
      other_money_kind: ["income", "expense"],
      position_status: [
        "scheduled",
        "active",
        "awarded",
        "retired",
        "cancelled",
        "completed",
      ],
    },
  },
} as const

