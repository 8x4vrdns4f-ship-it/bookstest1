import { DateField, NumberField, TimeField } from "@/components/ui/date-time-fields";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { currencySymbol } from "@/lib/clientPortal";
import { BREAK_OPTIONS } from "@/lib/shiftsMath";

export const WEEKDAYS = [
  { v: 1, l: "Mon" }, { v: 2, l: "Tue" }, { v: 3, l: "Wed" }, { v: 4, l: "Thu" },
  { v: 5, l: "Fri" }, { v: 6, l: "Sat" }, { v: 0, l: "Sun" },
];

export type Schedule = {
  id?: string;
  employee_id: string;
  weekdays: number[];
  start_time: string;
  end_time: string;
  break_minutes?: number;
  effective_from: string;
};

const today = () => new Date().toISOString().split("T")[0];

export const describeSchedule = (s?: Schedule | null) => {
  if (!s || !s.weekdays.length) return "No weekly schedule";
  const days = WEEKDAYS.filter((d) => s.weekdays.includes(d.v)).map((d) => d.l).join(", ");
  return `${days} · ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`;
};

const WeeklyScheduleEditor = ({
  userId,
  employeeId,
  onSaved,
  canViewPay = false,
  currency = "GBP",
}: {
  userId: string;
  employeeId: string;
  onSaved?: () => void;
  canViewPay?: boolean;
  currency?: string;
}) => {
  const { toast } = useToast();
  const [existing, setExisting] = useState<Schedule | null>(null);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [hourlyRate, setHourlyRate] = useState("");
  const [when, setWhen] = useState<"today" | "date">("today");
  const [fromDate, setFromDate] = useState(today());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const scheduleRequest = supabase
        .from("employee_schedules")
        .select("id, employee_id, weekdays, start_time, end_time, break_minutes, effective_from")
        .eq("employee_id", employeeId)
        .maybeSingle();
      const payRequest = canViewPay
        ? supabase.from("employee_pay").select("hourly_rate").eq("employee_id", employeeId).maybeSingle()
        : Promise.resolve({ data: null });
      const [{ data }, { data: pay }] = await Promise.all([scheduleRequest, payRequest]);
      setExisting(data as Schedule | null);
      if (data) {
        setDays(data.weekdays);
        setStart(data.start_time.slice(0, 5));
        setEnd(data.end_time.slice(0, 5));
        setBreakMinutes(String(data.break_minutes ?? 0));
      }
      setHourlyRate(pay?.hourly_rate == null ? "" : String(pay.hourly_rate));
    })();
  }, [employeeId, canViewPay]);

  const toggle = (v: number) =>
    setDays((d) => (d.includes(v) ? d.filter((x) => x !== v) : [...d, v]));

  const save = async () => {
    if (!days.length) return toast({ title: "Pick at least one day", variant: "destructive" });
    if (end <= start) return toast({ title: "End time must be after start time", variant: "destructive" });
    setSaving(true);
    const from = when === "today" ? today() : fromDate;
    const breakValue = Number(breakMinutes);
    const { error } = await supabase.from("employee_schedules").upsert(
      { user_id: userId, employee_id: employeeId, weekdays: days, start_time: start, end_time: end, break_minutes: breakValue, effective_from: from },
      { onConflict: "employee_id" },
    );
    if (!error) {
      const { error: e2 } = await supabase.rpc("apply_employee_schedule", { _employee_id: employeeId, _from: from, _replace: true });
      if (e2) { setSaving(false); return toast({ title: "Error", description: e2.message, variant: "destructive" }); }
      if (canViewPay) {
        const payError = hourlyRate.trim() === ""
          ? (await supabase.from("employee_pay").delete().eq("employee_id", employeeId)).error
          : (await supabase.from("employee_pay").upsert({ employee_id: employeeId, user_id: userId, hourly_rate: Number(hourlyRate) }, { onConflict: "employee_id" })).error;
        if (payError) { setSaving(false); return toast({ title: "Hourly pay couldn't be saved", description: payError.message, variant: "destructive" }); }
      }
    }
    setSaving(false);
    if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
    toast({ title: "Usual week saved", description: `Shifts filled in from ${from}.` });
    setExisting({ employee_id: employeeId, weekdays: days, start_time: start, end_time: end, break_minutes: breakValue, effective_from: from });
    onSaved?.();
  };

  const remove = async () => {
    setSaving(true);
    await supabase.from("employee_schedules").delete().eq("employee_id", employeeId);
    await supabase.rpc("apply_employee_schedule", { _employee_id: employeeId, _from: today(), _replace: true });
    setSaving(false);
    setExisting(null);
    toast({ title: "Usual week removed", description: "Future automatic shifts were cleared." });
    onSaved?.();
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-medium text-foreground mb-2">1. Which days do they work?</p>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((d) => (
            <button
              key={d.v}
              type="button"
              onClick={() => toggle(d.v)}
              className={cn(
                "px-3 py-1.5 rounded-md border text-sm transition-colors",
                days.includes(d.v)
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {d.l}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-foreground mb-2">2. What hours? (same for each of those days)</p>
        <div className="flex items-center gap-2">
          <TimeField value={start} onChange={(e) => setStart(e.target.value)} className="w-28 bg-secondary border-border" />
          <span className="text-muted-foreground">–</span>
          <TimeField value={end} onChange={(e) => setEnd(e.target.value)} className="w-28 bg-secondary border-border" />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Label htmlFor="schedule-break" className="text-sm text-muted-foreground">Unpaid break</Label>
          <Select value={breakMinutes} onValueChange={setBreakMinutes}>
            <SelectTrigger id="schedule-break" className="min-h-11 w-32 bg-secondary"><SelectValue /></SelectTrigger>
            <SelectContent>{BREAK_OPTIONS.map((value) => <SelectItem key={value} value={String(value)}>{value === 0 ? "None" : `${value} min`}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-foreground mb-2">3. Starting when?</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant={when === "today" ? "default" : "outline"} onClick={() => setWhen("today")}>From today</Button>
          <Button type="button" size="sm" variant={when === "date" ? "default" : "outline"} onClick={() => setWhen("date")}>From a date</Button>
          {when === "date" && (
            <DateField min={today()} value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-auto bg-secondary border-border" />
          )}
        </div>
      </div>
      {canViewPay && (
        <div>
          <Label htmlFor="hourly-pay" className="text-sm font-medium text-foreground">Hourly pay (optional)</Label>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{currencySymbol(currency)}</span>
            <NumberField id="hourly-pay" optional min={0} max={999999.99} step={0.01} value={hourlyRate} onChange={(event) => setHourlyRate(event.target.value)} placeholder="Not set" className="bg-secondary" />
            <span className="text-sm text-muted-foreground">per hour</span>
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        This repeats every week, with no end date, until you change it. Days you've changed by hand are kept.
      </p>
      <div className="flex gap-2">
        <Button onClick={save} disabled={saving} className="flex-1">{saving ? "Saving…" : "Save as their usual week"}</Button>
        {existing && <Button variant="outline" onClick={remove} disabled={saving}>Remove</Button>}
      </div>
    </div>
  );
};

export default WeeklyScheduleEditor;
