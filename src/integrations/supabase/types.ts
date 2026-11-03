export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      car_of_the_day: {
        Row: {
          created_at: string;
          day: string;
          id: string;
          owner_id: string;
          reason: string | null;
          spot_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          day: string;
          id?: string;
          owner_id: string;
          reason?: string | null;
          spot_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          day?: string;
          id?: string;
          owner_id?: string;
          reason?: string | null;
          spot_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "car_of_the_day_spot_id_fkey";
            columns: ["spot_id"];
            isOneToOne: false;
            referencedRelation: "spots";
            referencedColumns: ["id"];
          },
        ];
      };
      car_submissions: {
        Row: {
          aspiration: string | null;
          body_style: string | null;
          country_of_origin: string | null;
          created_at: string;
          cylinder_count: number | null;
          description: string | null;
          displacement_liters: number | null;
          drivetrain: string | null;
          engine: string | null;
          fuel_type: string | null;
          fun_facts: string[];
          generation: string | null;
          horsepower: number | null;
          id: string;
          make: string;
          model: string;
          rarity: string | null;
          review_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source_name: string;
          source_spot_id: string | null;
          source_url: string;
          status: string;
          submitted_by: string;
          top_speed_mph: number | null;
          torque_lb_ft: number | null;
          transmission: string | null;
          trim: string | null;
          updated_at: string;
          year_end: number | null;
          year_start: number;
          zero_to_sixty_seconds: number | null;
        };
        Insert: {
          aspiration?: string | null;
          body_style?: string | null;
          country_of_origin?: string | null;
          created_at?: string;
          cylinder_count?: number | null;
          description?: string | null;
          displacement_liters?: number | null;
          drivetrain?: string | null;
          engine?: string | null;
          fuel_type?: string | null;
          fun_facts?: string[];
          generation?: string | null;
          horsepower?: number | null;
          id?: string;
          make: string;
          model: string;
          rarity?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source_name?: string;
          source_spot_id?: string | null;
          source_url?: string;
          status?: string;
          submitted_by: string;
          top_speed_mph?: number | null;
          torque_lb_ft?: number | null;
          transmission?: string | null;
          trim?: string | null;
          updated_at?: string;
          year_end?: number | null;
          year_start: number;
          zero_to_sixty_seconds?: number | null;
        };
        Update: {
          aspiration?: string | null;
          body_style?: string | null;
          country_of_origin?: string | null;
          created_at?: string;
          cylinder_count?: number | null;
          description?: string | null;
          displacement_liters?: number | null;
          drivetrain?: string | null;
          engine?: string | null;
          fuel_type?: string | null;
          fun_facts?: string[];
          generation?: string | null;
          horsepower?: number | null;
          id?: string;
          make?: string;
          model?: string;
          rarity?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source_name?: string;
          source_spot_id?: string | null;
          source_url?: string;
          status?: string;
          submitted_by?: string;
          top_speed_mph?: number | null;
          torque_lb_ft?: number | null;
          transmission?: string | null;
          trim?: string | null;
          updated_at?: string;
          year_end?: number | null;
          year_start?: number;
          zero_to_sixty_seconds?: number | null;
        };
        Relationships: [];
      };
      cars: {
        Row: {
          aspiration: string | null;
          body_style: string | null;
          country_of_origin: string | null;
          created_at: string;
          cylinder_count: number | null;
          description: string | null;
          displacement_liters: number | null;
          drivetrain: string | null;
          engine: string | null;
          fuel_type: string | null;
          fun_facts: string[];
          generation: string | null;
          horsepower: number | null;
          id: string;
          image_url: string | null;
          is_active: boolean;
          last_verified_at: string;
          make: string;
          model: string;
          previous_price_usd: number | null;
          price_usd: number | null;
          rarity: string | null;
          search_vector: unknown;
          source_name: string;
          source_url: string;
          top_speed_mph: number | null;
          torque_lb_ft: number | null;
          transmission: string | null;
          trim: string | null;
          updated_at: string;
          year_end: number | null;
          year_start: number;
          zero_to_sixty_seconds: number | null;
        };
        Insert: {
          aspiration?: string | null;
          body_style?: string | null;
          country_of_origin?: string | null;
          created_at?: string;
          cylinder_count?: number | null;
          description?: string | null;
          displacement_liters?: number | null;
          drivetrain?: string | null;
          engine?: string | null;
          fuel_type?: string | null;
          fun_facts?: string[];
          generation?: string | null;
          horsepower?: number | null;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          last_verified_at?: string;
          make: string;
          model: string;
          previous_price_usd?: number | null;
          price_usd?: number | null;
          rarity?: string | null;
          search_vector?: unknown;
          source_name: string;
          source_url: string;
          top_speed_mph?: number | null;
          torque_lb_ft?: number | null;
          transmission?: string | null;
          trim?: string | null;
          updated_at?: string;
          year_end?: number | null;
          year_start: number;
          zero_to_sixty_seconds?: number | null;
        };
        Update: {
          aspiration?: string | null;
          body_style?: string | null;
          country_of_origin?: string | null;
          created_at?: string;
          cylinder_count?: number | null;
          description?: string | null;
          displacement_liters?: number | null;
          drivetrain?: string | null;
          engine?: string | null;
          fuel_type?: string | null;
          fun_facts?: string[];
          generation?: string | null;
          horsepower?: number | null;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          last_verified_at?: string;
          make?: string;
          model?: string;
          previous_price_usd?: number | null;
          price_usd?: number | null;
          rarity?: string | null;
          search_vector?: unknown;
          source_name?: string;
          source_url?: string;
          top_speed_mph?: number | null;
          torque_lb_ft?: number | null;
          transmission?: string | null;
          trim?: string | null;
          updated_at?: string;
          year_end?: number | null;
          year_start?: number;
          zero_to_sixty_seconds?: number | null;
        };
        Relationships: [];
      };
      clan_chat_blocks: {
        Row: {
          blocked_by: string;
          clan_id: string;
          created_at: string;
          id: string;
          reason: string | null;
          user_id: string;
        };
        Insert: {
          blocked_by: string;
          clan_id: string;
          created_at?: string;
          id?: string;
          reason?: string | null;
          user_id: string;
        };
        Update: {
          blocked_by?: string;
          clan_id?: string;
          created_at?: string;
          id?: string;
          reason?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clan_chat_blocks_clan_id_fkey";
            columns: ["clan_id"];
            isOneToOne: false;
            referencedRelation: "clans";
            referencedColumns: ["id"];
          },
        ];
      };
      clan_join_requests: {
        Row: {
          clan_id: string;
          created_at: string;
          id: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          clan_id: string;
          created_at?: string;
          id?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          clan_id?: string;
          created_at?: string;
          id?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clan_join_requests_clan_id_fkey";
            columns: ["clan_id"];
            isOneToOne: false;
            referencedRelation: "clans";
            referencedColumns: ["id"];
          },
        ];
      };
      clan_members: {
        Row: {
          clan_id: string;
          created_at: string;
          id: string;
          role: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          clan_id: string;
          created_at?: string;
          id?: string;
          role?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          clan_id?: string;
          created_at?: string;
          id?: string;
          role?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clan_members_clan_id_fkey";
            columns: ["clan_id"];
            isOneToOne: false;
            referencedRelation: "clans";
            referencedColumns: ["id"];
          },
        ];
      };
      clan_messages: {
        Row: {
          body: string;
          clan_id: string;
          created_at: string;
          id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          body: string;
          clan_id: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          clan_id?: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clan_messages_clan_id_fkey";
            columns: ["clan_id"];
            isOneToOne: false;
            referencedRelation: "clans";
            referencedColumns: ["id"];
          },
        ];
      };
      clans: {
        Row: {
          accent_color: string | null;
          code: string;
          created_at: string;
          crest_key: string;
          description: string | null;
          id: string;
          is_private: boolean;
          leader_id: string;
          name: string;
          primary_color: string | null;
          updated_at: string;
        };
        Insert: {
          accent_color?: string | null;
          code: string;
          created_at?: string;
          crest_key?: string;
          description?: string | null;
          id?: string;
          is_private?: boolean;
          leader_id: string;
          name: string;
          primary_color?: string | null;
          updated_at?: string;
        };
        Update: {
          accent_color?: string | null;
          code?: string;
          created_at?: string;
          crest_key?: string;
          description?: string | null;
          id?: string;
          is_private?: boolean;
          leader_id?: string;
          name?: string;
          primary_color?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      cotd_winners: {
        Row: {
          car_key: string;
          created_at: string;
          day: string;
          id: string;
          scope: string;
          scope_key: string;
          spot_id: string | null;
        };
        Insert: {
          car_key: string;
          created_at?: string;
          day: string;
          id?: string;
          scope: string;
          scope_key: string;
          spot_id?: string | null;
        };
        Update: {
          car_key?: string;
          created_at?: string;
          day?: string;
          id?: string;
          scope?: string;
          scope_key?: string;
          spot_id?: string | null;
        };
        Relationships: [];
      };
      friends: {
        Row: {
          addressee_id: string;
          created_at: string;
          id: string;
          requester_id: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          addressee_id: string;
          created_at?: string;
          id?: string;
          requester_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          addressee_id?: string;
          created_at?: string;
          id?: string;
          requester_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          kind: string;
          link: string | null;
          read_at: string | null;
          title: string;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          link?: string | null;
          read_at?: string | null;
          title: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string | null;
          read_at?: string | null;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          friend_code: string;
          id: string;
          two_factor_enabled: boolean;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          friend_code: string;
          id: string;
          two_factor_enabled?: boolean;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          friend_code?: string;
          id?: string;
          two_factor_enabled?: boolean;
        };
        Relationships: [];
      };
      reactions: {
        Row: {
          created_at: string;
          emoji: string;
          id: string;
          target_id: string;
          target_type: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          emoji: string;
          id?: string;
          target_id: string;
          target_type: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          emoji?: string;
          id?: string;
          target_id?: string;
          target_type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      scan_usage: {
        Row: {
          count: number;
          cycle_start: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          count?: number;
          cycle_start?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          count?: number;
          cycle_start?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      spot_photos: {
        Row: {
          angle: string | null;
          created_at: string;
          id: string;
          photo_path: string;
          spot_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          angle?: string | null;
          created_at?: string;
          id?: string;
          photo_path: string;
          spot_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          angle?: string | null;
          created_at?: string;
          id?: string;
          photo_path?: string;
          spot_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "spot_photos_spot_id_fkey";
            columns: ["spot_id"];
            isOneToOne: false;
            referencedRelation: "spots";
            referencedColumns: ["id"];
          },
        ];
      };
      spots: {
        Row: {
          car_slug: string;
          color: string | null;
          color_history: string[];
          cotd_comment: string | null;
          cotd_song: Json | null;
          drivetrain: string | null;
          engine: string | null;
          first_spotted_at: string;
          for_trade: boolean;
          hp: number | null;
          id: string;
          last_spotted_at: string;
          make: string | null;
          model: string | null;
          mods: string | null;
          note: string | null;
          photo_path: string | null;
          plate_fingerprint: string | null;
          previous_price_usd: number | null;
          price_usd: number | null;
          rarity: string | null;
          times_spotted: number;
          top_speed: number | null;
          user_id: string;
          year: string | null;
          zero_to_sixty: number | null;
        };
        Insert: {
          car_slug: string;
          color?: string | null;
          color_history?: string[];
          cotd_comment?: string | null;
          cotd_song?: Json | null;
          drivetrain?: string | null;
          engine?: string | null;
          first_spotted_at?: string;
          for_trade?: boolean;
          hp?: number | null;
          id?: string;
          last_spotted_at?: string;
          make?: string | null;
          model?: string | null;
          mods?: string | null;
          note?: string | null;
          photo_path?: string | null;
          plate_fingerprint?: string | null;
          previous_price_usd?: number | null;
          price_usd?: number | null;
          rarity?: string | null;
          times_spotted?: number;
          top_speed?: number | null;
          user_id: string;
          year?: string | null;
          zero_to_sixty?: number | null;
        };
        Update: {
          car_slug?: string;
          color?: string | null;
          color_history?: string[];
          cotd_comment?: string | null;
          cotd_song?: Json | null;
          drivetrain?: string | null;
          engine?: string | null;
          first_spotted_at?: string;
          for_trade?: boolean;
          hp?: number | null;
          id?: string;
          last_spotted_at?: string;
          make?: string | null;
          model?: string | null;
          mods?: string | null;
          note?: string | null;
          photo_path?: string | null;
          plate_fingerprint?: string | null;
          previous_price_usd?: number | null;
          price_usd?: number | null;
          rarity?: string | null;
          times_spotted?: number;
          top_speed?: number | null;
          user_id?: string;
          year?: string | null;
          zero_to_sixty?: number | null;
        };
        Relationships: [];
      };
      trade_offer_items: {
        Row: {
          created_at: string;
          id: string;
          offer_id: string;
          side: string;
          spot_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          offer_id: string;
          side: string;
          spot_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          offer_id?: string;
          side?: string;
          spot_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trade_offer_items_offer_id_fkey";
            columns: ["offer_id"];
            isOneToOne: false;
            referencedRelation: "trade_offers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trade_offer_items_spot_id_fkey";
            columns: ["spot_id"];
            isOneToOne: false;
            referencedRelation: "spots";
            referencedColumns: ["id"];
          },
        ];
      };
      trade_offers: {
        Row: {
          created_at: string;
          from_user_id: string;
          id: string;
          message: string | null;
          offered_spot_id: string | null;
          requested_spot_id: string | null;
          status: string;
          to_user_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          from_user_id: string;
          id?: string;
          message?: string | null;
          offered_spot_id?: string | null;
          requested_spot_id?: string | null;
          status?: string;
          to_user_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          from_user_id?: string;
          id?: string;
          message?: string | null;
          offered_spot_id?: string | null;
          requested_spot_id?: string | null;
          status?: string;
          to_user_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trade_offers_offered_spot_id_fkey";
            columns: ["offered_spot_id"];
            isOneToOne: false;
            referencedRelation: "spots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trade_offers_requested_spot_id_fkey";
            columns: ["requested_spot_id"];
            isOneToOne: false;
            referencedRelation: "spots";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_friend_by_code: {
        Args: { _code: string };
        Returns: {
          friend_name: string;
          outcome: string;
        }[];
      };
      add_friend_by_id: {
        Args: { _user_id: string };
        Returns: {
          friend_name: string;
          outcome: string;
        }[];
      };
      are_friends: { Args: { _a: string; _b: string }; Returns: boolean };
      block_clan_member: {
        Args: { _reason?: string; _user_id: string };
        Returns: string;
      };
      cancel_trade_offer: { Args: { _offer_id: string }; Returns: string };
      clan_cars: {
        Args: never;
        Returns: {
          car_slug: string;
          clan_id: string;
          clan_name: string;
          color: string;
          cotd_comment: string;
          cotd_song: Json;
          drivetrain: string;
          engine: string;
          hp: number;
          id: string;
          last_spotted_at: string;
          make: string;
          model: string;
          mods: string;
          owner_name: string;
          photo_count: number;
          photo_path: string;
          previous_price_usd: number;
          price_usd: number;
          rarity: string;
          top_speed: number;
          user_id: string;
          year: string;
          zero_to_sixty: number;
        }[];
      };
      clan_of: { Args: { _user_id: string }; Returns: string };
      create_clan: {
        Args: { _description?: string; _is_private?: boolean; _name: string };
        Returns: {
          clan_id: string;
          code: string;
          outcome: string;
        }[];
      };
      delete_my_account: { Args: never; Returns: string };
      display_name_of: { Args: { _user_id: string }; Returns: string };
      generate_clan_code: { Args: never; Returns: string };
      generate_friend_code: { Args: never; Returns: string };
      get_clan_overview: { Args: never; Returns: Json };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      in_same_clan: { Args: { _a: string; _b: string }; Returns: boolean };
      increment_scan_usage: {
        Args: { _limit: number };
        Returns: {
          allowed: boolean;
          remaining: number;
          resets_at: string;
          used: number;
        }[];
      };
      is_chat_blocked: {
        Args: { _clan_id: string; _user_id: string };
        Returns: boolean;
      };
      is_clan_leader: {
        Args: { _clan_id: string; _user_id: string };
        Returns: boolean;
      };
      is_clan_member: {
        Args: { _clan_id: string; _user_id: string };
        Returns: boolean;
      };
      is_clan_mod: {
        Args: { _clan_id: string; _user_id: string };
        Returns: boolean;
      };
      is_username_available: { Args: { _name: string }; Returns: boolean };
      join_clan: {
        Args: { _clan_id?: string; _code?: string };
        Returns: {
          clan_name: string;
          outcome: string;
        }[];
      };
      kick_clan_member: { Args: { _user_id: string }; Returns: string };
      leave_clan: { Args: never; Returns: string };
      list_clan_blocks: {
        Args: never;
        Returns: {
          blocked_by: string;
          blocked_by_name: string;
          created_at: string;
          display_name: string;
          reason: string;
          user_id: string;
        }[];
      };
      list_clan_messages: {
        Args: { _limit?: number };
        Returns: {
          author_name: string;
          body: string;
          created_at: string;
          id: string;
          role: string;
          user_id: string;
        }[];
      };
      list_friends: {
        Args: never;
        Returns: {
          created_at: string;
          direction: string;
          display_name: string;
          friend_code: string;
          friend_id: string;
          status: string;
        }[];
      };
      list_notifications: {
        Args: { _limit?: number };
        Returns: {
          body: string;
          created_at: string;
          id: string;
          kind: string;
          link: string;
          read_at: string;
          title: string;
        }[];
      };
      mark_notifications_read: { Args: { _ids?: string[] }; Returns: number };
      my_clan_theme: { Args: never; Returns: Json };
      notify_car_of_the_day: {
        Args: { _body: string; _title: string };
        Returns: boolean;
      };
      push_notification: {
        Args: {
          _body: string;
          _kind: string;
          _link: string;
          _title: string;
          _user_id: string;
        };
        Returns: undefined;
      };
      record_cotd_winner:
        | {
            Args: {
              _car_key: string;
              _scope: string;
              _scope_key: string;
              _spot_id: string;
            };
            Returns: string;
          }
        | {
            Args: {
              _car_key: string;
              _day: string;
              _scope: string;
              _scope_key: string;
              _spot_id: string;
            };
            Returns: string;
          };
      refund_scan_usage: { Args: never; Returns: undefined };
      register_push_token: {
        Args: { _platform?: string; _token: string };
        Returns: undefined;
      };
      respond_to_clan_request: {
        Args: { _accept: boolean; _request_id: string };
        Returns: string;
      };
      respond_to_friend_request: {
        Args: { _accept: boolean; _friend_id: string };
        Returns: string;
      };
      respond_to_trade_offer: {
        Args: { _accept: boolean; _offer_id: string };
        Returns: string;
      };
      review_car_submission: {
        Args: { _approve: boolean; _note?: string; _submission_id: string };
        Returns: string;
      };
      search_clans: {
        Args: { _q: string };
        Returns: {
          code: string;
          id: string;
          is_private: boolean;
          leader_name: string;
          member_count: number;
          name: string;
          request_status: string;
        }[];
      };
      set_clan_role: {
        Args: { _role: string; _user_id: string };
        Returns: string;
      };
      shared_spot: { Args: { _spot_id: string }; Returns: Json };
      spotter_profile: {
        Args: { _today?: string; _user_id: string };
        Returns: Json;
      };
      unblock_clan_member: { Args: { _user_id: string }; Returns: string };
      unregister_all_push_tokens: { Args: never; Returns: undefined };
      update_clan:
        | {
            Args: {
              _description?: string;
              _is_private?: boolean;
              _name?: string;
            };
            Returns: string;
          }
        | {
            Args: {
              _accent_color?: string;
              _crest_key?: string;
              _description?: string;
              _is_private?: boolean;
              _name?: string;
              _primary_color?: string;
            };
            Returns: string;
          };
    };
    Enums: {
      app_role: "admin" | "user";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const;
