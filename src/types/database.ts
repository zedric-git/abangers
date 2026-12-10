export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  public: {
    Tables: {
      booking_bills: {
        Row: {
          amount: number;
          booking_id: string;
          category: string;
          created_at: string;
          due_date: string;
          id: string;
          label: string;
          landlord_id: string;
          note: string | null;
          paid_at: string | null;
          payment_method: string | null;
          payment_reference: string | null;
          renter_id: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          amount: number;
          booking_id: string;
          category: string;
          created_at?: string;
          due_date: string;
          id?: string;
          label: string;
          landlord_id: string;
          note?: string | null;
          paid_at?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          renter_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          booking_id?: string;
          category?: string;
          created_at?: string;
          due_date?: string;
          id?: string;
          label?: string;
          landlord_id?: string;
          note?: string | null;
          paid_at?: string | null;
          payment_method?: string | null;
          payment_reference?: string | null;
          renter_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_bills_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_bills_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_bills_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      bookings: {
        Row: {
          created_at: string;
          id: string;
          listing_id: string;
          renter_id: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          listing_id: string;
          renter_id: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          listing_id?: string;
          renter_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          created_at: string;
          id: string;
          landlord_id: string;
          listing_id: string;
          renter_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          landlord_id: string;
          listing_id: string;
          renter_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          landlord_id?: string;
          listing_id?: string;
          renter_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversations_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      favorites: {
        Row: {
          created_at: string;
          listing_id: string;
          renter_id: string;
        };
        Insert: {
          created_at?: string;
          listing_id: string;
          renter_id: string;
        };
        Update: {
          created_at?: string;
          listing_id?: string;
          renter_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "favorites_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "favorites_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      landlord_verifications: {
        Row: {
          consent_given_at: string;
          id: string;
          id_back_path: string | null;
          id_front_path: string;
          id_type: string;
          landlord_id: string;
          rejection_reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          selfie_path: string;
          status: string;
          submitted_at: string;
        };
        Insert: {
          consent_given_at: string;
          id?: string;
          id_back_path?: string | null;
          id_front_path: string;
          id_type: string;
          landlord_id: string;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          selfie_path: string;
          status?: string;
          submitted_at?: string;
        };
        Update: {
          consent_given_at?: string;
          id?: string;
          id_back_path?: string | null;
          id_front_path?: string;
          id_type?: string;
          landlord_id?: string;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          selfie_path?: string;
          status?: string;
          submitted_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "landlord_verifications_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "landlord_verifications_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      landlord_visit_availability: {
        Row: {
          available_days: number[];
          created_at: string;
          end_time: string;
          landlord_id: string;
          start_time: string;
          updated_at: string;
        };
        Insert: {
          available_days: number[];
          created_at?: string;
          end_time: string;
          landlord_id: string;
          start_time: string;
          updated_at?: string;
        };
        Update: {
          available_days?: number[];
          created_at?: string;
          end_time?: string;
          landlord_id?: string;
          start_time?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "landlord_visit_availability_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listing_views: {
        Row: {
          created_at: string;
          id: string;
          listing_id: string;
          viewer_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          listing_id: string;
          viewer_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          listing_id?: string;
          viewer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listing_views_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "listing_views_viewer_id_fkey";
            columns: ["viewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listings: {
        Row: {
          address: string;
          allowed_gender: string | null;
          amenities: string[];
          availability_status: string;
          available_rooms: number;
          bathroom_features: string[] | null;
          city: string | null;
          contact_info: string;
          cover_image: string | null;
          created_at: string;
          description: string | null;
          house_rules: string | null;
          id: string;
          images: string[] | null;
          kitchen_features: string[] | null;
          landlord_id: string;
          latitude: number | null;
          laundry_features: string[] | null;
          longitude: number | null;
          monthly_rent: number;
          occupancy_type: string | null;
          property_type: string | null;
          room_features: string[] | null;
          safety_features: string[] | null;
          title: string;
          total_rooms: number | null;
          updated_at: string;
          utilities: string[] | null;
          visibility: string;
        };
        Insert: {
          address: string;
          allowed_gender?: string | null;
          amenities?: string[];
          availability_status?: string;
          available_rooms?: number;
          bathroom_features?: string[] | null;
          city?: string | null;
          contact_info: string;
          cover_image?: string | null;
          created_at?: string;
          description?: string | null;
          house_rules?: string | null;
          id?: string;
          images?: string[] | null;
          kitchen_features?: string[] | null;
          landlord_id: string;
          latitude?: number | null;
          laundry_features?: string[] | null;
          longitude?: number | null;
          monthly_rent: number;
          occupancy_type?: string | null;
          property_type?: string | null;
          room_features?: string[] | null;
          safety_features?: string[] | null;
          title: string;
          total_rooms?: number | null;
          updated_at?: string;
          utilities?: string[] | null;
          visibility?: string;
        };
        Update: {
          address?: string;
          allowed_gender?: string | null;
          amenities?: string[];
          availability_status?: string;
          available_rooms?: number;
          bathroom_features?: string[] | null;
          city?: string | null;
          contact_info?: string;
          cover_image?: string | null;
          created_at?: string;
          description?: string | null;
          house_rules?: string | null;
          id?: string;
          images?: string[] | null;
          kitchen_features?: string[] | null;
          landlord_id?: string;
          latitude?: number | null;
          laundry_features?: string[] | null;
          longitude?: number | null;
          monthly_rent?: number;
          occupancy_type?: string | null;
          property_type?: string | null;
          room_features?: string[] | null;
          safety_features?: string[] | null;
          title?: string;
          total_rooms?: number | null;
          updated_at?: string;
          utilities?: string[] | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listings_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          content: string | null;
          conversation_id: string;
          created_at: string;
          file_name: string | null;
          id: string;
          read_at: string | null;
          sender_id: string;
          storage_path: string | null;
        };
        Insert: {
          content?: string | null;
          conversation_id: string;
          created_at?: string;
          file_name?: string | null;
          id?: string;
          read_at?: string | null;
          sender_id: string;
          storage_path?: string | null;
        };
        Update: {
          content?: string | null;
          conversation_id?: string;
          created_at?: string;
          file_name?: string | null;
          id?: string;
          read_at?: string | null;
          sender_id?: string;
          storage_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          id: string;
          link: string | null;
          message: string;
          read: boolean;
          title: string;
          type: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          link?: string | null;
          message: string;
          read?: boolean;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          link?: string | null;
          message?: string;
          read?: boolean;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          contact_number: string | null;
          created_at: string;
          email: string | null;
          facebook_url: string | null;
          full_name: string | null;
          gender: string | null;
          id: string;
          instagram_url: string | null;
          occupation_status: string | null;
          profile_completed: boolean;
          role: string;
          x_url: string | null;
        };
        Insert: {
          contact_number?: string | null;
          created_at?: string;
          email?: string | null;
          facebook_url?: string | null;
          full_name?: string | null;
          gender?: string | null;
          id: string;
          instagram_url?: string | null;
          occupation_status?: string | null;
          profile_completed?: boolean;
          role: string;
          x_url?: string | null;
        };
        Update: {
          contact_number?: string | null;
          created_at?: string;
          email?: string | null;
          facebook_url?: string | null;
          full_name?: string | null;
          gender?: string | null;
          id?: string;
          instagram_url?: string | null;
          occupation_status?: string | null;
          profile_completed?: boolean;
          role?: string;
          x_url?: string | null;
        };
        Relationships: [];
      };
      visit_requests: {
        Row: {
          attendees: number;
          created_at: string;
          decline_reason: string | null;
          end_time: string;
          id: string;
          landlord_id: string;
          listing_id: string;
          message: string | null;
          renter_id: string;
          start_time: string;
          status: string;
          updated_at: string;
          visit_date: string;
        };
        Insert: {
          attendees?: number;
          created_at?: string;
          decline_reason?: string | null;
          end_time: string;
          id?: string;
          landlord_id: string;
          listing_id: string;
          message?: string | null;
          renter_id: string;
          start_time: string;
          status?: string;
          updated_at?: string;
          visit_date: string;
        };
        Update: {
          attendees?: number;
          created_at?: string;
          decline_reason?: string | null;
          end_time?: string;
          id?: string;
          landlord_id?: string;
          listing_id?: string;
          message?: string | null;
          renter_id?: string;
          start_time?: string;
          status?: string;
          updated_at?: string;
          visit_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_requests_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_requests_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_requests_renter_id_fkey";
            columns: ["renter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      send_first_message: {
        Args: { p_content?: string; p_listing_id: string };
        Returns: {
          content: string | null;
          conversation_id: string;
          created_at: string;
          file_name: string | null;
          id: string;
          read_at: string | null;
          sender_id: string;
          storage_path: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "messages";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
