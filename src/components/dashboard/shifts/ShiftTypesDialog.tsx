import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimeField } from "@/components/ui/date-time-fields";
import { useToast } from "@/hooks/use-toast";
import { BREAK_OPTIONS, type ShiftType } from "@/lib/shiftsMath";

export default function ShiftTypesDialog({ userId, types, onClose, onChanged }: {
  userId: string;
  types: ShiftType[];
  onClose: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ShiftType | null>(null);
  const [name, setName] = useState("");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [busy, setBusy] = useState(false);

  const openForm = (type?: ShiftType) => {
    setEditing(type || null);
    setName(type?.name || "");
    setStart(type?.start_time.slice(0, 5) || "09:00");
    setEnd(type?.end_time.slice(0, 5) || "17:00");
    setBreakMinutes(String(type?.break_minutes ?? 0));
    setFormOpen(true);
  };

  const save = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) return toast({ title: "Give this shift type a name", variant: "destructive" });
    if (end <= start) return toast({ title: "End time must be after start time", variant: "destructive" });
    if (!editing && types.length >= 12) return toast({ title: "You can save up to 12 shift types", variant: "destructive" });
    setBusy(true);
    const wasEditing = !!editing;
    try {
      const values = { name: trimmedName, start_time: start, end_time: end, break_minutes: Number(breakMinutes) };
      const { error } = editing
        ? await supabase.from("shift_types").update(values).eq("id", editing.id)
        : await supabase.from("shift_types").insert({ ...values, user_id: userId });
      if (error) throw error;
      setFormOpen(false);
      setEditing(null);
      await onChanged();
      toast({ title: wasEditing ? "Shift type updated" : "Shift type added" });
    } catch (error) {
      toast({ title: "Couldn't save shift type", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (type: ShiftType) => {
    setBusy(true);
    try {
      const { error } = await supabase.from("shift_types").delete().eq("id", type.id);
      if (error) throw error;
      await onChanged();
      toast({ title: "Shift type deleted" });
    } catch (error) {
      toast({ title: "Couldn't delete shift type", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto border-border bg-card">
        <DialogHeader>
          <DialogTitle>Shift types</DialogTitle>
          <DialogDescription>Save your usual shift times to use them in one tap.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{types.length}/12 saved</p>
            <Button size="sm" onClick={() => openForm()} disabled={busy || types.length >= 12 || formOpen} className="min-h-10 gap-1.5">
              <Plus size={14} /> Add shift type
            </Button>
          </div>

          {types.length === 0 && !formOpen ? (
            <div className="rounded-lg border border-dashed border-border bg-secondary/40 p-5 text-center text-sm text-muted-foreground">
              Save shifts you use a lot, like Early or Late, to add them in one tap.
            </div>
          ) : (
            <div className="space-y-2">
              {types.map((type) => (
                <div key={type.id} className="flex items-center gap-2 rounded-lg border border-border bg-secondary/40 p-3">
                  <p className="min-w-0 flex-1 text-sm text-foreground">
                    <span className="font-medium">{type.name}</span>
                    <span className="text-muted-foreground"> · {type.start_time.slice(0, 5)}–{type.end_time.slice(0, 5)}{type.break_minutes > 0 ? ` · ${type.break_minutes}m break` : ""}</span>
                  </p>
                  <Button variant="ghost" size="icon" onClick={() => openForm(type)} disabled={busy} aria-label={`Edit ${type.name}`} className="min-h-10 min-w-10 shrink-0"><Pencil size={15} /></Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" disabled={busy} aria-label={`Delete ${type.name}`} className="min-h-10 min-w-10 shrink-0 text-destructive"><Trash2 size={15} /></Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="border-border bg-card">
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete {type.name}?</AlertDialogTitle>
                        <AlertDialogDescription>Shifts already using these times won't change.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => remove(type)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </div>
          )}

          {formOpen && (
            <div className="space-y-4 rounded-lg border border-border bg-background p-4">
              <p className="text-sm font-medium text-foreground">{editing ? `Edit ${editing.name}` : "New shift type"}</p>
              <div className="space-y-2">
                <Label htmlFor="shift-type-name">Name</Label>
                <Input id="shift-type-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={30} placeholder="Early" autoFocus />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="space-y-2"><Label htmlFor="shift-type-start">Starts</Label><TimeField id="shift-type-start" value={start} onChange={(event) => setStart(event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="shift-type-end">Ends</Label><TimeField id="shift-type-end" value={end} onChange={(event) => setEnd(event.target.value)} /></div>
                <div className="space-y-2">
                  <Label htmlFor="shift-type-break">Unpaid break</Label>
                  <Select value={breakMinutes} onValueChange={setBreakMinutes}>
                    <SelectTrigger id="shift-type-break" className="min-h-10 w-32 bg-secondary"><SelectValue /></SelectTrigger>
                    <SelectContent>{BREAK_OPTIONS.map((value) => <SelectItem key={value} value={String(value)}>{value === 0 ? "None" : `${value} min`}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setFormOpen(false); setEditing(null); }} disabled={busy}>Cancel</Button>
                <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save type"}</Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
