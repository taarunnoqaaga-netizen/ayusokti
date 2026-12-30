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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_bootstrap_tokens: {
        Row: {
          expires_at: string
          id: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          id: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          expires_at?: string
          id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          actor_username: string
          created_at: string
          details: NonNullable<Json>
          entity_id: string
          entity_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          actor_username?: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string
          entity_type?: string
          id?: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          actor_username?: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          last_address: string | null
          last_order_at: string | null
          location_latitude: number | null
          location_longitude: number | null
          notes: string
          phone: string
          tags: string[]
          total_orders: number
          total_spent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          last_address?: string | null
          last_order_at?: string | null
          location_latitude?: number | null
          location_longitude?: number | null
          notes?: string
          phone: string
          tags?: string[]
          total_orders?: number
          total_spent?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          last_address?: string | null
          last_order_at?: string | null
          location_latitude?: number | null
          location_longitude?: number | null
          notes?: string
          phone?: string
          tags?: string[]
          total_orders?: number
          total_spent?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_profiles: {
        Row: {
          address: string | null
          address_type: string | null
          created_at: string
          full_name: string
          id: string
          location_latitude: number | null
          location_longitude: number | null
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          address_type?: string | null
          created_at?: string
          full_name: string
          id: string
          location_latitude?: number | null
          location_longitude?: number | null
          phone: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          address_type?: string | null
          created_at?: string
          full_name?: string
          id?: string
          location_latitude?: number | null
          location_longitude?: number | null
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          description: string
          details: NonNullable<Json>
          event_type: string
          id: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          description?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          order_id: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          description?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: string
          archived_at: string | null
          area: string | null
          assigned_to: string | null
          courier_booked_at: string | null
          courier_consignment_id: string | null
          courier_provider: string | null
          courier_response: Json | null
          courier_status: string | null
          courier_tracking_code: string | null
          created_at: string
          customer_id: string | null
          customer_name: string
          customer_profile_id: string | null
          delivery_latitude: number | null
          delivery_longitude: number | null
          district: string | null
          follow_up_at: string | null
          id: string
          internal_note: string
          invoice: string | null
          last_contacted_at: string | null
          partner_commission: number
          partner_discount: number
          partner_id: string | null
          payment_method: string
          payment_status: string
          phone: string
          product_name: string
          quantity: number
          referral_code: string | null
          shipping_charge: number
          source: string
          status: string
          subtotal: number
          thana: string | null
          total: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          archived_at?: string | null
          area?: string | null
          assigned_to?: string | null
          courier_booked_at?: string | null
          courier_consignment_id?: string | null
          courier_provider?: string | null
          courier_response?: Json | null
          courier_status?: string | null
          courier_tracking_code?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name: string
          customer_profile_id?: string | null
          delivery_latitude?: number | null
          delivery_longitude?: number | null
          district?: string | null
          follow_up_at?: string | null
          id?: string
          internal_note?: string
          invoice?: string | null
          last_contacted_at?: string | null
          partner_commission?: number
          partner_discount?: number
          partner_id?: string | null
          payment_method?: string
          payment_status?: string
          phone: string
          product_name?: string
          quantity?: number
          referral_code?: string | null
          shipping_charge?: number
          source?: string
          status?: string
          subtotal?: number
          thana?: string | null
          total?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          address?: string
          archived_at?: string | null
          area?: string | null
          assigned_to?: string | null
          courier_booked_at?: string | null
          courier_consignment_id?: string | null
          courier_provider?: string | null
          courier_response?: Json | null
          courier_status?: string | null
          courier_tracking_code?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string
          customer_profile_id?: string | null
          delivery_latitude?: number | null
          delivery_longitude?: number | null
          district?: string | null
          follow_up_at?: string | null
          id?: string
          internal_note?: string
          invoice?: string | null
          last_contacted_at?: string | null
          partner_commission?: number
          partner_discount?: number
          partner_id?: string | null
          payment_method?: string
          payment_status?: string
          phone?: string
          product_name?: string
          quantity?: number
          referral_code?: string | null
          shipping_charge?: number
          source?: string
          status?: string
          subtotal?: number
          thana?: string | null
          total?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_profile_id_fkey"
            columns: ["customer_profile_id"]
            isOneToOne: false
            referencedRelation: "customer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_commissions: {
        Row: {
          commission_amount: number
          courier_status: string | null
          created_at: string
          id: string
          order_id: string
          order_status: string | null
          order_total: number
          partner_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          commission_amount: number
          courier_status?: string | null
          created_at?: string
          id?: string
          order_id: string
          order_status?: string | null
          order_total: number
          partner_id: string
          status?: string
        }
        Update: {
          commission_amount?: number
          courier_status?: string | null
          created_at?: string
          id?: string
          order_id?: string
          order_status?: string | null
          order_total?: number
          partner_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_commissions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_commissions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_messages: {
        Row: {
          broadcast_id: string | null
          created_at: string
          id: string
          message: string
          partner_id: string
          read_at: string | null
          sender_id: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          broadcast_id?: string | null
          created_at?: string
          id?: string
          message: string
          partner_id: string
          read_at?: string | null
          sender_id: string
          sender_role: string
        }
        Update: {
          broadcast_id?: string | null
          created_at?: string
          id?: string
          message?: string
          partner_id?: string
          read_at?: string | null
          sender_id?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_messages_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_withdrawals: {
        Row: {
          admin_note: string | null
          amount: number
          approved_at: string | null
          approved_by: string | null
          bkash_number: string
          id: string
          partner_id: string
          processed_at: string | null
          processed_by: string | null
          requested_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          bkash_number: string
          id?: string
          partner_id: string
          processed_at?: string | null
          processed_by?: string | null
          requested_at?: string
          status?: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          bkash_number?: string
          id?: string
          partner_id?: string
          processed_at?: string | null
          processed_by?: string | null
          requested_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_withdrawals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          bkash_number: string | null
          commission_activated_at: string | null
          created_at: string
          full_name: string | null
          id: string
          partner_code: string
          phone: string | null
          status: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          bkash_number?: string | null
          commission_activated_at?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          partner_code?: string
          phone?: string | null
          status?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          bkash_number?: string | null
          commission_activated_at?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          partner_code?: string
          phone?: string | null
          status?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
          created_at: string
          description: string
          id: string
          is_active: boolean
          name: string
          price: number
          slug: string
          stock: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          name: string
          price?: number
          slug: string
          stock?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          slug?: string
          stock?: number
          updated_at?: string
        }
        Relationships: []
      }
      staff_profiles: {
        Row: {
          created_at: string
          created_by: string | null
          display_name: string
          is_active: boolean
          last_login_at: string | null
          permissions: NonNullable<Json>
          role: string
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_name?: string
          is_active?: boolean
          last_login_at?: string | null
          permissions?: NonNullable<Json>
          role?: string
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_name?: string
          is_active?: boolean
          last_login_at?: string | null
          permissions?: NonNullable<Json>
          role?: string
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      steadfast_webhook_events: {
        Row: {
          consignment_id: string | null
          event_key: string
          id: string
          invoice: string | null
          notification_type: string
          payload: NonNullable<Json>
          received_at: string
        }
        ComputedFields: never
        Insert: {
          consignment_id?: string | null
          event_key: string
          id?: string
          invoice?: string | null
          notification_type: string
          payload?: NonNullable<Json>
          received_at?: string
        }
        Update: {
          consignment_id?: string | null
          event_key?: string
          id?: string
          invoice?: string | null
          notification_type?: string
          payload?: NonNullable<Json>
          received_at?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          setting_key: string
          setting_value?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          setting_key?: string
          setting_value?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      support_conversations: {
        Row: {
          created_at: string
          customer_id: string
          customer_name: string
          customer_phone: string
          id: string
          last_message_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          customer_name: string
          customer_phone: string
          id?: string
          last_message_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          customer_name?: string
          customer_phone?: string
          id?: string
          last_message_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          file_name: string | null
          file_path: string | null
          file_size: number | null
          file_type: string | null
          id: string
          read_at: string | null
          sender_id: string
          sender_name: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          conversation_id: string
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          read_at?: string | null
          sender_id: string
          sender_name: string
          sender_role: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          read_at?: string | null
          sender_id?: string
          sender_name?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      verified_products: {
        Row: {
          created_at: string
          created_by: string | null
          display_phone: string
          id: string
          is_active: boolean
          label: string | null
          phone_normalized: string
          revoked_at: string | null
          updated_at: string
          verification_token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_phone: string
          id?: string
          is_active?: boolean
          label?: string | null
          phone_normalized: string
          revoked_at?: string | null
          updated_at?: string
          verification_token: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_phone?: string
          id?: string
          is_active?: boolean
          label?: string | null
          phone_normalized?: string
          revoked_at?: string | null
          updated_at?: string
          verification_token?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_steadfast_credentials: {
        Args: Record<PropertyKey, never>
        Returns: {
          api_key: string
          secret_key: string
        }[]
      }
      partner_dashboard_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      partner_join: {
        Args: { p_bkash?: string; p_name?: string }
        Returns: {
          bkash_number: string | null
          commission_activated_at: string | null
          created_at: string
          full_name: string | null
          id: string
          partner_code: string
          phone: string | null
          status: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "partners"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      partner_request_withdrawal: {
        Args: { p_amount: number; p_bkash: string }
        Returns: string
      }
      set_steadfast_credentials: {
        Args: { p_api_key: string; p_secret_key: string }
        Returns: undefined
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
