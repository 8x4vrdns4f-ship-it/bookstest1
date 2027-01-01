// Database and Stripe wiring for paid gift packs, used by the gift-pack
// function and the Stripe webhook.
import { type FulfilDeps, giftCodeFromBytes } from "./gift-packs.ts";

// deno-lint-ignore no-explicit-any
type Any = any;

export function fulfilDeps(admin: Any, stripe: Any, env: string): FulfilDeps {
  return {
    env,
    exists: async (sessionId) => {
      const { data, error } = await admin.from("gift_codes").select("id").eq("stripe_checkout_session_id", sessionId).maybeSingle();
      if (error) throw new Error(error.message);
      return !!data;
    },
    paymentReversed: async (id) => {
      const intent = await stripe.paymentIntents.retrieve(id, { expand: ["latest_charge"] });
      const charge = intent.latest_charge;
      return !!charge && typeof charge === "object" && (charge.amount_refunded > 0 || charge.disputed === true);
    },
    insert: async (gift) => {
      const { error } = await admin.from("gift_codes")
        .upsert(gift, { onConflict: "stripe_checkout_session_id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    newCode: () => giftCodeFromBytes(crypto.getRandomValues(new Uint8Array(8))),
  };
}

/** A refund made in Stripe, or a chargeback, cancels a code nobody has used. */
export async function voidUnusedGift(admin: Any, paymentIntent: unknown): Promise<void> {
  const id = typeof paymentIntent === "string" ? paymentIntent : (paymentIntent as { id?: string } | null)?.id;
  if (!id) return;
  const { error } = await admin.from("gift_codes")
    .update({ refunded_at: new Date().toISOString(), stripe_refund_id: "stripe" })
    .eq("stripe_payment_intent_id", id).is("redeemed_at", null).is("refunded_at", null);
  if (error) throw new Error(error.message);
}
