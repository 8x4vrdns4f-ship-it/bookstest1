import { DateField, NumberField, TimeField } from "@/components/ui/date-time-fields";
import { useId, useState } from "react";
import { format } from "date-fns";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Clock } from "lucide-react";

interface Props {
  userId: string;
  businessName: string;
  partySizeEnabled?: boolean;
}

const WaitlistDialog = ({ userId, businessName, partySizeEnabled = false }: Props) => {
  const fieldId = useId();
  const today = format(new Date(), "yyyy-MM-dd");
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "", email: "", phone: "", service: "",
    date: "", start: "", end: "", partySize: "", notes: "",
  });

  const submit = async () => {
    const validation = z.object({
      name: z.string().trim().min(1, "Please add your name"),
      email: z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please check your email address"),
      date: z.string().min(1, "Please pick a date").refine((date) => date >= format(new Date(), "yyyy-MM-dd"), "Please pick today or a future date"),
    }).safeParse(form);
    if (!validation.success) {
      toast({ title: validation.error.issues[0]?.message, variant: "destructive" });
      return;
    }
    if (form.start && form.end && form.end <= form.start) {
      toast({ title: "'To' must be after 'From'", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.rpc("join_waitlist", {
      p_user_id: userId,
      p_client_name: validation.data.name,
      p_client_email: validation.data.email,
      p_client_phone: form.phone || null,
      p_service: form.service || null,
      p_preferred_date: form.date,
      p_preferred_time_start: form.start || null,
      p_preferred_time_end: form.end || null,
      p_party_size: form.partySize ? Number(form.partySize) : null,
      p_notes: form.notes || null,
    });
    setSaving(false);
    if (error) {
      console.error("Could not join the waitlist", error);
      toast({ title: "Couldn't join the waitlist", description: `Please try again, or contact ${businessName.trim() || "the business"} directly.`, variant: "destructive" });
      return;
    }

    // The confirmation email is sent server-side: a visitor joining a waitlist
    // is not signed in, and app-email only accepts authenticated callers.
    try {
      await supabase.functions.invoke("confirm-waitlist-join", {
        body: { user_id: userId, client_email: validation.data.email, preferred_date: form.date },
      });
    } catch { /* non-fatal */ }

    toast({ title: "You're on the waitlist", description: "We'll email you as soon as a slot opens." });
    setOpen(false);
    setForm({ name: "", email: "", phone: "", service: "", date: "", start: "", end: "", partySize: "", notes: "" });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-10 gap-2">
          <Clock size={16} /> Join the waitlist
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Join the waitlist</DialogTitle>
          <DialogDescription>
            Fully booked on your preferred day? Leave your details and we'll email you the moment a slot opens.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-name`}>Name</Label>
              <Input id={`${fieldId}-name`} className="min-h-10" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-email`}>Email</Label>
              <Input id={`${fieldId}-email`} className="min-h-10" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-phone`}>Phone (optional)</Label>
              <Input id={`${fieldId}-phone`} className="min-h-10" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-service`}>Service (optional)</Label>
              <Input id={`${fieldId}-service`} className="min-h-10" value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${fieldId}-date`}>Preferred date</Label>
            <DateField id={`${fieldId}-date`} className="min-h-10 w-full min-w-0" min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div className={`grid gap-3 ${partySizeEnabled ? "grid-cols-3" : "grid-cols-2"}`}>
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-start`}>From (optional)</Label>
              <TimeField id={`${fieldId}-start`} className="min-h-10 w-full min-w-0" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-end`}>To (optional)</Label>
              <TimeField id={`${fieldId}-end`} className="min-h-10 w-full min-w-0" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
            </div>
            {partySizeEnabled && <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-partySize`}>Party</Label>
              <NumberField id={`${fieldId}-partySize`} className="min-h-10" min={1} value={form.partySize} onChange={(e) => setForm({ ...form, partySize: e.target.value })} />
            </div>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${fieldId}-notes`}>Notes (optional)</Label>
            <Textarea id={`${fieldId}-notes`} className="min-h-10" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button className="min-h-10" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button className="min-h-10" onClick={submit} disabled={saving}>{saving ? "Joining…" : "Join waitlist"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default WaitlistDialog;
