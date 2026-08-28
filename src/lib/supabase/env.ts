interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

function requiredPublicValue(
  name: "NEXT_PUBLIC_SUPABASE_ANON_KEY" | "NEXT_PUBLIC_SUPABASE_URL",
): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error("Supabase public configuration is unavailable.");
  }

  return value;
}

export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  return {
    url: requiredPublicValue("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: requiredPublicValue("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  };
}
