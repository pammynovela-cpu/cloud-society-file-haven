import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="64" height="64" rx="16" className="fill-secondary" />
      <path
        d="M21 44a10 10 0 0 1-1.4-19.9A13 13 0 0 1 44.6 22 11 11 0 0 1 44 44Z"
        className="fill-primary"
      />
      <circle cx="46" cy="18" r="4" className="fill-gold" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-lg font-semibold tracking-tight text-foreground">
        Cloud Society
      </span>
    </span>
  );
}
