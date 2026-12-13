import { useEffect, useMemo, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { planCopyWeek, ymd, type CopyMode, type DayHours, type ShiftLike, type SkipLike, type TimeOffLike } from "@/lib/shiftsMath";
import type { ShiftEmployee } from "./ShiftCellDialog";

export default function CopyWeekDialog({ userId, sourceWeekStart, employees, hours, onClose, onSaved }: {
  userId: string;
  sourceWeekStart: string;
  employees: ShiftEmployee[];
  hours: Record<string, DayHours> | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [weeks, setWeeks] = useState<1 | 2 | 4>(1);
  const [mode, setMode] = useState<CopyMode>("empty");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shifts, setShifts] = useState<ShiftLike[]>([]);
  const [skips, setSkips] = useState<SkipLike[]>([]);
  const [timeOff, setTimeOff] = useState<TimeOffLike[]>([]);
  const [closedDates, setClosedDates] = useState<string[]>([]);
  const targetEnd = ymd(addDays(parseISO(sourceWeekStart), weeks * 7 + 6));

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      const [shiftRows, skipRows, leaveRows, overrideRows] = await Promise.all([
        supabase.from("employee_shifts").select("id, employee_id, shift_date, start_time, end_time, break_minutes, is_override").eq("user_id", userId).gte("shift_date", sourceWeekStart).lte("shift_date", targetEnd),
        supabase.from("employee_shift_skips").select("employee_id, skip_date").eq("user_id", userId).gte("skip_date", sourceWeekStart).lte("skip_date", targetEnd),
        supabase.from("time_off_requests").select("employee_id, start_date, end_date").eq("user_id", userId).eq("status", "approved").lte("start_date", targetEnd).gte("end_date", sourceWeekStart),
        supabase.from("date_overrides").select("override_date, closed").eq("user_id", userId).gte("override_date", sourceWeekStart).lte("override_date", targetEnd),
      ]);
      if (!alive) return;
      const error = shiftRows.error || skipRows.error || leaveRows.error || overrideRows.error;
      if (error) toast({ title: "Couldn't load the weeks to copy", description: error.message, variant: "destructive" });
      setShifts((shiftRows.data as ShiftLike[]) || []);
      setSkips(skipRows.data || []);
      setTimeOff(leaveRows.data || []);
      setClosedDates((overrideRows.data || []).filter((row) => row.closed).map((row) => row.override_date));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [userId, sourceWeekStart, targetEnd, toast]);

  const plan = useMemo(() => planCopyWeek({
    sourceWeekStart,
    weeks,
    mode,
    employeeIds: employees.map((employee) => employee.id),
    shifts,
    skips,
    timeOff,
    hours,
    closedDates,
  }), [sourceWeekStart, weeks, mode, employees, shifts, skips, timeOff, hours, closedDates]);
  const copied = plan.operations.filter((operation) => operation.shift).length;

  const copy = async () => {
    setSaving(true);
    try {
      for (const operation of plan.operations) {
        if (operation.deleteShiftIds.length) {
          const { error } = await supabase.from("employee_shifts").delete().in("id", operation.deleteShiftIds);
          if (error) throw error;
        }
        if (operation.shift) {
          const { error: skipError } = await supabase.from("employee_shift_skips").delete().eq("employee_id", operation.employeeId).eq("skip_date", operation.date);
          if (skipError) throw skipError;
          const { error } = await supabase.from("employee_shifts").insert({
            user_id: userId,
            employee_id: operation.employeeId,
            shift_date: operation.date,
            start_time: operation.shift.start,
            end_time: operation.shift.end,
            break_minutes: operation.shift.breakMinutes,
            is_override: true,
          });
          if (error) throw error;
        } else {
          const { error } = await supabase.from("employee_shift_skips").upsert({ user_id: userId, employee_id: operation.employeeId, skip_date: operation.date }, { onConflict: "employee_id,skip_date" });
          if (error) throw error;
        }
      }
      toast({ title: `Copied ${copied} shifts, skipped ${plan.skipped} holiday/closed days` });
      onSaved();
    } catch (error) {
      toast({ title: "Couldn't finish copying the week", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-w-md bg-card border-border">
        <DialogHeader>
          <DialogTitle>Copy week</DialogTitle>
          <DialogDescription>Copy {format(parseISO(sourceWeekStart), "d MMM")} to {format(addDays(parseISO(sourceWeekStart), 6), "d MMM yyyy")}. Copied shifts are one-off changes.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="copy-weeks">Copy into</Label>
            <Select value={String(weeks)} onValueChange={(value) => setWeeks(Number(value) as 1 | 2 | 4)}>
              <SelectTrigger id="copy-weeks" className="min-h-11 bg-secondary"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">The next week</SelectItem>
                <SelectItem value="2">The next 2 weeks</SelectItem>
                <SelectItem value="4">The next 4 weeks</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <RadioGroup value={mode} onValueChange={(value) => setMode(value as CopyMode)} className="gap-1">
            <Label htmlFor="copy-empty" className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3 text-sm font-normal">
              <RadioGroupItem value="empty" id="copy-empty" />
              Only fill empty days
            </Label>
            <Label htmlFor="copy-replace" className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3 text-sm font-normal">
              <RadioGroupItem value="replace" id="copy-replace" />
              Replace existing shifts
            </Label>
          </RadioGroup>
          <p className="text-xs leading-relaxed text-muted-foreground">Approved time off and closed business days are left unchanged. Off days are only copied when replacing existing shifts.</p>
          {!loading && <p className="rounded-lg bg-secondary p-3 text-sm text-foreground">Ready to copy {copied} shifts. {plan.skipped} holiday/closed days will be skipped.</p>}
        </div>
        <DialogFooter>
          <Button onClick={copy} disabled={loading || saving} className="min-h-11 w-full">{loading ? "Loading weeks…" : saving ? "Copying…" : "Copy week"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
