import { useState } from "react";
import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimeField } from "@/components/ui/date-time-fields";
import { useToast } from "@/hooks/use-toast";
import { BREAK_OPTIONS, formatHours, netShiftHours, quickTimes, type DayHours, type ShiftLike } from "@/lib/shiftsMath";
import type { Schedule } from "../WeeklyScheduleEditor";

export type ShiftEmployee = { id: string; name: string; position: string | null };

export default function ShiftCellDialog({ userId, emp, date, shift, schedule, dayHours, weekShifts, onClose, onSaved }: {
  userId: string;
  emp: ShiftEmployee;
  date: string;
  shift?: ShiftLike;
  schedule?: Schedule;
  dayHours?: DayHours;
  weekShifts: ShiftLike[];
  onClose: () => void;
  onSaved: (dayCount: number) => void;
}) {
  const { toast } = useToast();
  const [on, setOn] = useState(!!shift);
  const [start, setStart] = useState(shift?.start_time.slice(0, 5) || schedule?.start_time.slice(0, 5) || "09:00");
  const [end, setEnd] = useState(shift?.end_time.slice(0, 5) || schedule?.end_time.slice(0, 5) || "17:00");
  const [breakMinutes, setBreakMinutes] = useState(String(shift?.break_minutes ?? schedule?.break_minutes ?? 0));
  const [makeUsual, setMakeUsual] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedDates, setSelectedDates] = useState<Set<string>>(() => new Set([date]));
  const choices = quickTimes(schedule, dayHours, weekShifts);
  const weekStart = startOfWeek(parseISO(date), { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const extraDates = weekDays.map((day) => format(day, "yyyy-MM-dd")).filter((dayDate) => dayDate !== date && selectedDates.has(dayDate));

  const save = async () => {
    if (on && end <= start) return toast({ title: "End time must be after start time", variant: "destructive" });
    setSaving(true);
    try {
      if (on) {
        await supabase.from("employee_shift_skips").delete().eq("employee_id", emp.id).eq("skip_date", date);
        if (shift) {
          const { error } = await supabase.from("employee_shifts").update({ start_time: start, end_time: end, break_minutes: Number(breakMinutes), is_override: !makeUsual }).eq("id", shift.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("employee_shifts").insert({ user_id: userId, employee_id: emp.id, shift_date: date, start_time: start, end_time: end, break_minutes: Number(breakMinutes), is_override: true });
          if (error) throw error;
        }
        if (makeUsual && schedule) {
          await supabase.from("employee_schedules").update({ start_time: start, end_time: end, break_minutes: Number(breakMinutes) }).eq("employee_id", emp.id);
          await supabase.rpc("apply_employee_schedule", { _employee_id: emp.id, _from: format(new Date(), "yyyy-MM-dd"), _replace: true });
        }
        for (const extraDate of extraDates) {
          const { error: skipError } = await supabase.from("employee_shift_skips").delete().eq("employee_id", emp.id).eq("skip_date", extraDate);
          if (skipError) throw skipError;
          const existingShift = weekShifts.find((row) => row.employee_id === emp.id && row.shift_date === extraDate);
          if (existingShift) {
            const { error } = await supabase.from("employee_shifts").update({ start_time: start, end_time: end, break_minutes: Number(breakMinutes), is_override: true }).eq("id", existingShift.id);
            if (error) throw error;
          } else {
            const { error } = await supabase.from("employee_shifts").insert({ user_id: userId, employee_id: emp.id, shift_date: extraDate, start_time: start, end_time: end, break_minutes: Number(breakMinutes), is_override: true });
            if (error) throw error;
          }
        }
      } else if (shift) {
        await supabase.from("employee_shifts").delete().eq("id", shift.id);
        await supabase.from("employee_shift_skips").upsert({ user_id: userId, employee_id: emp.id, skip_date: date }, { onConflict: "employee_id,skip_date" });
      }
      onSaved(on ? selectedDates.size : 1);
    } catch (error) {
      toast({ title: "Couldn't save", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle>{emp.name} · {format(parseISO(date), "EEE d MMM")}</DialogTitle>
          <DialogDescription>Change just this day. Their usual week stays the same.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex min-h-12 items-center justify-between rounded-md border border-border p-3">
            <Label htmlFor="cell-on" className="text-foreground">Working this day</Label>
            <Switch id="cell-on" checked={on} onCheckedChange={setOn} />
          </div>
          {on && (
            <>
              {choices.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Quick times</p>
                  <div className="flex flex-wrap gap-2">
                    {choices.map((choice) => (
                      <button
                        key={choice.key}
                        type="button"
                        onClick={() => { setStart(choice.start); setEnd(choice.end); }}
                        className="min-h-10 rounded-full border border-border bg-secondary px-3 text-left text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10"
                      >
                        <span className="font-medium">{choice.label}</span>
                        <span className="ml-1 text-muted-foreground">{choice.start}–{choice.end}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <TimeField value={start} onChange={(event) => setStart(event.target.value)} />
                <span className="text-muted-foreground">to</span>
                <TimeField value={end} onChange={(event) => setEnd(event.target.value)} />
                <span className="ml-auto text-right text-xs text-muted-foreground">
                  {start}–{end}{Number(breakMinutes) > 0 ? ` · ${breakMinutes}m break` : ""} · {formatHours(netShiftHours(start, end, Number(breakMinutes)))}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Label htmlFor="cell-break" className="text-sm text-muted-foreground">Unpaid break</Label>
                <Select value={breakMinutes} onValueChange={setBreakMinutes}>
                  <SelectTrigger id="cell-break" className="min-h-11 w-32 bg-secondary"><SelectValue /></SelectTrigger>
                  <SelectContent>{BREAK_OPTIONS.map((value) => <SelectItem key={value} value={String(value)}>{value === 0 ? "None" : `${value} min`}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Also apply to</p>
                <div className="flex flex-wrap gap-1.5">
                  {weekDays.map((day) => {
                    const dayDate = format(day, "yyyy-MM-dd");
                    const clickedDay = dayDate === date;
                    const selected = selectedDates.has(dayDate);
                    return (
                      <button
                        key={dayDate}
                        type="button"
                        disabled={clickedDay}
                        aria-pressed={selected}
                        aria-label={`Apply to ${format(day, "EEEE d MMMM")}`}
                        onClick={() => setSelectedDates((current) => {
                          const next = new Set(current);
                          if (next.has(dayDate)) next.delete(dayDate);
                          else next.add(dayDate);
                          return next;
                        })}
                        className={`min-h-9 min-w-10 rounded-full border px-2 text-xs font-medium transition-colors ${selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary text-foreground hover:border-primary/50 hover:bg-primary/10"} ${clickedDay ? "cursor-default" : ""}`}
                      >
                        {format(day, "EEE")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
          {on && schedule && (
            <label className="flex min-h-10 cursor-pointer items-start gap-2 text-sm text-muted-foreground">
              <Checkbox checked={makeUsual} onCheckedChange={(value) => setMakeUsual(!!value)} className="mt-0.5" />
              Make these their usual hours on every working day from today
            </label>
          )}
          {shift?.is_override && <p className="text-[11px] text-warning">This day is already a one-off change.</p>}
        </div>
        <DialogFooter>
          <Button onClick={save} disabled={saving} className="min-h-11 w-full">{saving ? "Saving…" : on && selectedDates.size > 1 ? `Save ${selectedDates.size} days` : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
