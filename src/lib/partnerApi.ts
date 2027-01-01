import { supabase } from "@/integrations/supabase/client";

/** Calls a partner server function and throws its message on any refusal. */
export async function callPartner<T = Record<string, unknown>>(
  fn: "partner-apply" | "partner-admin" | "partner-connect",
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) throw new Error("Something went wrong. Please try again.");
  const refusal = (data as { error?: string } | null)?.error;
  if (refusal) throw new Error(refusal);
  return data as T;
}
