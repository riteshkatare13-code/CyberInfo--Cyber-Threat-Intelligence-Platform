import * as React from "react";
import { useRef } from "react";
import { cn } from "@/lib/utils";

interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Maximum rotation in degrees applied on hover */
  maxTilt?: number;
  /** Disable the tilt interaction (glass styling still applies) */
  disableTilt?: boolean;
  /** Show the moving light "glare" sweep on hover */
  glare?: boolean;
  /** Extra classes applied to the inner glass surface (e.g. a selected-state ring) */
  innerClassName?: string;
  children: React.ReactNode;
}

/**
 * A glassmorphic panel that tilts in 3D toward the cursor, like the
 * threat-map / risk-tile widgets in commercial SOC tools (Darktrace,
 * SentinelOne, CrowdStrike). Falls back to a flat glass card on touch
 * devices and when `disableTilt` is set.
 */
export const TiltCard = React.forwardRef<HTMLDivElement, TiltCardProps>(
  ({ className, children, maxTilt = 8, disableTilt = false, glare = true, innerClassName, ...props }, forwardedRef) => {
    const innerRef = useRef<HTMLDivElement>(null);

    function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
      if (disableTilt) return;
      const el = innerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotateY = (px - 0.5) * maxTilt * 2;
      const rotateX = (0.5 - py) * maxTilt * 2;
      el.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(0)`;
      el.style.setProperty("--glare-x", `${px * 100}%`);
      el.style.setProperty("--glare-y", `${py * 100}%`);
      el.style.setProperty("--glare-opacity", "1");
    }

    function handleMouseLeave() {
      const el = innerRef.current;
      if (!el) return;
      el.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0)";
      el.style.setProperty("--glare-opacity", "0");
    }

    return (
      <div
        ref={forwardedRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={cn("group/tilt [perspective:900px]", className)}
        {...props}
      >
        <div
          ref={innerRef}
          className={cn(
            "card-3d glass-panel relative overflow-hidden rounded-xl transition-transform duration-200 ease-out will-change-transform",
            innerClassName,
          )}
        >
          {glare && (
            <div
              aria-hidden="true"
              className="card-glare pointer-events-none absolute inset-0 z-10 opacity-[var(--glare-opacity,0)] transition-opacity duration-300"
            />
          )}
          <div className="relative z-20">{children}</div>
        </div>
      </div>
    );
  }
);
TiltCard.displayName = "TiltCard";
