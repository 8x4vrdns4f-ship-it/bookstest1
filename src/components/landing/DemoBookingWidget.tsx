import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, ChevronLeft, Scissors, User, CalendarDays, Clock } from "lucide-react";

const SERVICES = [
  { id: "fade", name: "Skin fade", mins: 30, price: 22 },
  { id: "cut", name: "Classic haircut", mins: 30, price: 18 },
  { id: "beard", name: "Haircut & beard trim", mins: 45, price: 30 },
  { id: "kids", name: "Kids cut (under 12)", mins: 20, price: 14 },
];
const BARBERS = [
  { id: "any", name: "Any barber", note: "Earliest available" },
  { id: "jordan", name: "Jordan", note: "Fades & designs" },
  { id: "marcus", name: "Marcus", note: "Beards & classic cuts" },
  { id: "liam", name: "Liam", note: "Kids & scissor work" },
];
const TIMES = ["09:30", "10:15", "11:00", "12:30", "14:00", "15:15", "16:30", "17:45"];
const STEPS = ["Service", "Barber", "Time", "Details"] as const;

/** Fully local demo of the customer booking request flow. Nothing is saved or sent. */
export default function DemoBookingWidget({ embedded = false }: { embedded?: boolean }) {
  const [step, setStep] = useState(0);
  const [service, setService] = useState<string | null>(null);
  const [barber, setBarber] = useState<string | null>(null);
  const [day, setDay] = useState(0);
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [done, setDone] = useState(false);

  const days = useMemo(
    () => Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i + 1); return d; }),
    [],
  );
  const taken = (_time: string, index: number) => (index + day + (barber?.length ?? 0)) % 3 === 0;
  const svc = SERVICES.find((item) => item.id === service);
  const brb = BARBERS.find((item) => item.id === barber);
  const reset = () => { setStep(0); setService(null); setBarber(null); setTime(null); setName(""); setDone(false); };

  const widget = (
    <div className="w-full overflow-hidden rounded-2xl border border-border bg-background/70">
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-muted-foreground"><Scissors className="h-5 w-5" strokeWidth={1.5} /></div>
        <div>
          <div className="font-semibold text-foreground">The Sample Barbers</div>
          <div className="text-xs text-muted-foreground">Demo booking page</div>
        </div>
      </div>

      {done ? (
        <div className="space-y-4 p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary"><Check className="h-6 w-6" strokeWidth={1.5} /></div>
          <div className="text-lg font-semibold text-foreground">Request ready{name ? `, ${name.split(" ")[0]}` : ""}</div>
          <div className="space-y-1.5 rounded-xl bg-secondary/50 p-4 text-left text-sm">
            <div><span className="text-muted-foreground">Service:</span> {svc?.name} · £{svc?.price}</div>
            <div><span className="text-muted-foreground">Barber:</span> {brb?.name}</div>
            <div><span className="text-muted-foreground">When:</span> {days[day].toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })} at {time}</div>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">In a live booking, the business reviews your request before confirming it.</p>
          <div className="flex flex-col justify-center gap-2 min-[400px]:flex-row">
            <Button variant="outline" className="h-11" onClick={reset}>Try again</Button>
            <Button asChild className="h-11"><Link to="/auth?mode=signup">Start free</Link></Button>
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            {step > 0 && (
              <button onClick={() => setStep(step - 1)} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-secondary" aria-label="Back">
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <div className="grid flex-1 grid-cols-4 gap-1">
              {STEPS.map((item, index) => <div key={item} className={`h-1 rounded-full ${index <= step ? "bg-primary" : "bg-secondary"}`} />)}
            </div>
            <span className="w-14 text-right text-xs text-muted-foreground">{STEPS[step]}</span>
          </div>

          {step === 0 && (
            <div className="space-y-2">
              {SERVICES.map((item) => (
                <button key={item.id} onClick={() => { setService(item.id); setStep(1); }}
                  className={`flex min-h-11 w-full items-center justify-between rounded-xl border p-3 text-left transition-colors ${service === item.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}>
                  <div><div className="text-sm font-medium text-foreground">{item.name}</div><div className="text-xs text-muted-foreground">{item.mins} min</div></div>
                  <div className="text-sm font-semibold text-foreground">£{item.price}</div>
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-2 gap-2">
              {BARBERS.map((item) => (
                <button key={item.id} onClick={() => { setBarber(item.id); setTime(null); setStep(2); }}
                  className={`min-h-11 rounded-xl border p-3 text-left transition-colors ${barber === item.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}>
                  <div className="mb-2 grid h-9 w-9 place-items-center rounded-full bg-secondary"><User className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} /></div>
                  <div className="text-sm font-medium text-foreground">{item.name}</div>
                  <div className="text-[11px] text-muted-foreground">{item.note}</div>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex gap-2 overflow-x-auto pb-1">
                {days.map((date, index) => (
                  <button key={date.toISOString()} onClick={() => { setDay(index); setTime(null); }}
                    className={`min-h-11 min-w-14 shrink-0 rounded-xl border px-3 py-2 text-center ${day === index ? "border-primary bg-primary/10" : "border-border"}`}>
                    <div className="text-[11px] text-muted-foreground">{date.toLocaleDateString(undefined, { weekday: "short" })}</div>
                    <div className="font-semibold text-foreground">{date.getDate()}</div>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {TIMES.map((item, index) => {
                  const off = taken(item, index);
                  return (
                    <button key={item} disabled={off} onClick={() => { setTime(item); setStep(3); }}
                      className={`min-h-11 rounded-lg border py-2 text-sm ${off ? "cursor-not-allowed border-border text-muted-foreground/40 line-through" : time === item ? "border-primary bg-primary/10 text-foreground" : "border-border text-foreground hover:border-primary/40"}`}>
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); setDone(true); }}>
              <div className="space-y-1 rounded-xl bg-secondary/50 p-3 text-sm">
                <div className="flex items-center gap-2"><Scissors className="h-3.5 w-3.5 text-primary" />{svc?.name} · £{svc?.price}</div>
                <div className="flex items-center gap-2"><User className="h-3.5 w-3.5 text-primary" />{brb?.name}</div>
                <div className="flex flex-wrap items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-primary" />{days[day].toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}<Clock className="ml-2 h-3.5 w-3.5 text-primary" />{time}</div>
              </div>
              <Input aria-label="Your name" placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} className="h-11" />
              <Input aria-label="Email (demo, not used)" placeholder="Email (demo, not used)" type="email" disabled className="h-11" />
              <Button type="submit" className="h-11 w-full">Send booking request</Button>
              <p className="text-center text-[11px] text-muted-foreground">Demo only. Nothing is saved or sent.</p>
            </form>
          )}
        </div>
      )}
    </div>
  );

  if (embedded) return widget;

  return (
    <section id="try-demo" className="border-t border-border px-6 py-16 md:px-16 md:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold text-foreground md:text-4xl">Try the customer booking flow</h2>
          <p className="mt-4 text-muted-foreground">Choose a service, barber and time in this local demo. Nothing is saved or sent.</p>
          <Button asChild className="mt-6 h-11"><Link to="/auth?mode=signup">Start free</Link></Button>
        </div>
        <div className="mx-auto w-full max-w-md">{widget}</div>
      </div>
    </section>
  );
}
