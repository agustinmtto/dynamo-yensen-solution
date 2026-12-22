export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  api: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      actualizar_permisos: {
        Args: { anteriores: string[]; destino: string; nuevos: string[] };
        Returns: undefined;
      };
      acuerdo_panel: { Args: { clave: string; datos: Json }; Returns: Json };
      anular_pago: {
        Args: { clave_peticion: string; pago: string; razon: string };
        Returns: Json;
      };
      archivos_panel: { Args: Record<PropertyKey, never>; Returns: Json };
      asignar_permiso: {
        Args: { codigo_permiso: string; conceder: boolean; destino: string };
        Returns: undefined;
      };
      catalogo: { Args: Record<PropertyKey, never>; Returns: Json };
      cheques_panel: { Args: Record<PropertyKey, never>; Returns: Json };
      confirmar_panel: {
        Args: { accion: string; clave_peticion: string; datos: Json };
        Returns: Json;
      };
      contactos_stock: { Args: { buscar: string }; Returns: Json };
      editar_contacto: { Args: { clave: string; datos: Json }; Returns: Json };
      editar_publicacion: {
        Args: { accion: string; clave_peticion: string; datos: Json };
        Returns: Json;
      };
      equipo: { Args: Record<PropertyKey, never>; Returns: Json };
      guardar_persona: {
        Args: { accion: string; clave_peticion: string; datos: Json };
        Returns: Json;
      };
      historial_pagos: { Args: { pagina: number }; Returns: Json };
      historial_panel: { Args: { registro: string }; Returns: Json };
      informes: { Args: { desde?: string; hasta?: string }; Returns: Json };
      listar_caja: {
        Args: { cuenta_id_filtro?: string; pagina?: number; vista?: string };
        Returns: Json;
      };
      listar_comercio: {
        Args: { pagina?: number; vista: string };
        Returns: Json;
      };
      listar_personas: {
        Args: { pagina: number; papelera: boolean };
        Returns: Json;
      };
      listar_publicaciones: { Args: { pagina?: number }; Returns: Json };
      listar_stock: {
        Args: { buscar: string; pagina: number; vista: string };
        Returns: Json;
      };
      movimiento_panel: { Args: { clave: string; datos: Json }; Returns: Json };
      operar_caja: {
        Args: { accion: string; clave_peticion: string; datos: Json };
        Returns: Json;
      };
      operar_comercio: {
        Args: { accion: string; clave_peticion: string; datos: Json };
        Returns: Json;
      };
      operar_stock: {
        Args: { accion: string; clave_peticion: string; datos: Json };
        Returns: Json;
      };
      panel: { Args: Record<PropertyKey, never>; Returns: Json };
      peticion_confirmada: { Args: { p_clave: string }; Returns: boolean };
      suspender_usuario: {
        Args: { destino: string; motivo: string };
        Returns: undefined;
      };
      unidad_panel: { Args: { clave: string; datos: Json }; Returns: Json };
      vincular_invitado: {
        Args: { identidad: string; nombre_usuario: string };
        Returns: string;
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

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "api">];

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
  api: {
    Enums: {},
  },
} as const;
