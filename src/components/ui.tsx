"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "@/lib/store";
import type { User } from "@/lib/types";
import { cx, hueFor } from "@/lib/utils";
import { IX } from "./Icons";

export function Avatar({ user, size = 28, className }: { user: User; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (user.avatarUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl.replace("_normal.", "_200x200.")}
        alt=""
        width={size}
        height={size}
        onError={() => setBroken(true)}
        referrerPolicy="no-referrer"
        className={cx("inline-block shrink-0 rounded-full bg-neutral-200 object-cover dark:bg-neutral-700", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  const hue = hueFor(user.id);
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      className={cx("inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white", className)}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `linear-gradient(160deg, hsl(${hue} 55% 62%), hsl(${hue} 50% 46%))`,
      }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

/** Small X-connected identity indicator: the account signed in through X. Not a verification badge. */
export function XBadge({ user, withHandle = true }: { user: User; withHandle?: boolean }) {
  const { toast } = useStore();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (user.isDev || !user.xId) return toast("This is a temporary developer account, not linked to X.");
        window.open(`https://x.com/${encodeURIComponent(user.handle)}`, "_blank", "noopener,noreferrer");
      }}
      title="Connected with X. This confirms the X account, not a real-world identity."
      className="inline-flex items-center gap-1 rounded text-[12px] text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100"
    >
      <span className="inline-flex h-[15px] w-[15px] items-center justify-center rounded-[4px] bg-neutral-900 text-white dark:bg-white dark:text-black">
        <IX size={9} />
      </span>
      {withHandle && <span>@{user.handle}</span>}
    </button>
  );
}

export function MockTag({ className }: { className?: string }) {
  return (
    <span
      title="Not live yet"
      className={cx(
        "rounded-[5px] border border-dashed border-amber-500/60 px-1.5 py-px text-[10.5px] font-medium text-amber-700 dark:text-amber-300",
        className
      )}
    >
      Soon
    </span>
  );
}

export type MenuItem =
  | { label: string; onClick: () => void; icon?: ReactNode; danger?: boolean; checked?: boolean; disabled?: boolean }
  | "sep";

export function Menu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ x: Math.min(x, window.innerWidth - r.width - 8), y: Math.min(y, window.innerHeight - r.height - 8) });
  }, [x, y]);
  useEffect(() => {
    const close = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      role="menu"
      className="fixed z-50 min-w-[200px] rounded-lg border border-black/10 bg-white/95 p-1 text-[13px] shadow-xl backdrop-blur dark:border-white/10 dark:bg-[#2a2a2a]/95"
      style={{ left: pos.x, top: pos.y }}
    >
      {items.map((it, i) =>
        it === "sep" ? (
          <div key={i} className="my-1 h-px bg-black/10 dark:bg-white/10" />
        ) : (
          <button
            key={i}
            role="menuitem"
            disabled={it.disabled}
            onClick={() => {
              onClose();
              it.onClick();
            }}
            className={cx(
              "flex w-full items-center gap-2 rounded-[5px] px-2 py-[5px] text-left hover:bg-accentstrong hover:text-white disabled:opacity-40 disabled:hover:bg-transparent",
              it.danger && "text-red-600 dark:text-red-400"
            )}
          >
            <span className="flex w-4 justify-center opacity-80">{it.checked ? "✓" : it.icon}</span>
            {it.label}
          </button>
        )
      )}
    </div>
  );
}

export function useMenu() {
  const [m, setM] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const open = (e: { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void }, items: MenuItem[]) => {
    e.preventDefault?.();
    e.stopPropagation?.();
    setM({ x: e.clientX, y: e.clientY, items });
  };
  const openAt = (el: HTMLElement, items: MenuItem[]) => {
    const r = el.getBoundingClientRect();
    setM({ x: r.left, y: r.bottom + 4, items });
  };
  const node = m ? <Menu {...m} onClose={() => setM(null)} /> : null;
  return { open, openAt, node };
}

export function Dialog({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/25 p-4 dark:bg-black/50" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={cx("max-h-[90dvh] w-full overflow-y-auto rounded-xl", wide ? "max-w-[540px]" : "max-w-[380px]",
          " border border-black/10 bg-[#f6f6f6] p-5 text-[13px] shadow-2xl dark:border-white/10 dark:bg-[#2b2b2b]")}
      >
        <h2 className="mb-3 text-[14px] font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Btn({ primary, danger, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; danger?: boolean }) {
  return (
    <button
      {...p}
      className={cx(
        "rounded-md px-3 py-[5px] text-[13px] font-medium shadow-sm transition-colors disabled:opacity-50",
        danger
          ? "bg-red-600 text-white hover:opacity-90"
          : primary
          ? "bg-accentstrong text-white hover:opacity-90"
          : "border border-black/10 bg-white hover:bg-neutral-50 dark:border-white/10 dark:bg-white/10 dark:hover:bg-white/15",
        className
      )}
    />
  );
}

export function FollowBtn({ on, onClick, label = "Follow", small }: { on: boolean; onClick: () => void; label?: string; small?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "rounded-full font-medium transition-colors",
        small ? "px-2.5 py-[2px] text-[12px]" : "px-3.5 py-1 text-[13px]",
        on
          ? "border border-black/15 text-neutral-700 hover:border-red-400 hover:text-red-600 dark:border-white/20 dark:text-neutral-200"
          : "bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
      )}
    >
      {on ? "Following" : label}
    </button>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[76px] z-50 md:bottom-6 flex flex-col items-center gap-2">
      {toasts.map((t) => (
        <div key={t.id} role="status" className="pointer-events-auto flex max-w-[92vw] items-center gap-3 rounded-full bg-neutral-900/90 px-4 py-2 text-[13px] text-white shadow-lg backdrop-blur dark:bg-white/90 dark:text-black">
          <span className="min-w-0">{t.text}</span>
          {t.action && (
            <button
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
              className="shrink-0 font-semibold text-[#8fd9c6] hover:underline dark:text-accentstrong"
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The site's own host (e.g. openly.so once the domain is connected). */
export const PUBLIC_HOST =
  typeof window !== "undefined" ? window.location.host : (process.env.NEXT_PUBLIC_SITE_URL || "openly").replace(/^https?:\/\//, "");
export const noteUrl = (handle: string, noteId: string) => `${PUBLIC_HOST}/${handle}/${noteId}`;
