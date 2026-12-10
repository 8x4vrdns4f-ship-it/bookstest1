import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string };

export default function MultiSelect({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  className?: string;
}) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className={cn("h-10 justify-between gap-2 font-normal", className)}>
          <span className="truncate">
            {label}
            {value.length > 0 && <span className="ml-1.5 tabular-nums text-primary">({value.length})</span>}
          </span>
          <ChevronDown className="h-4 w-4 opacity-60 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1.5 max-h-80 overflow-y-auto">
        {options.length === 0 ? (
          <p className="px-2 py-3 text-[13px] text-muted-foreground">Nothing to pick yet.</p>
        ) : (
          options.map((o) => (
            <label
              key={o.value}
              className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[13px] hover:bg-muted/60"
            >
              <Checkbox checked={value.includes(o.value)} onCheckedChange={() => toggle(o.value)} />
              <span className="truncate">{o.label}</span>
            </label>
          ))
        )}
        {value.length > 0 && (
          <Button variant="ghost" size="sm" className="mt-1 h-9 w-full" onClick={() => onChange([])}>
            Clear
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
