import React, { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

const CustomCursor = () => {
  const [enabled, setEnabled] = useState(true);
  const [visible, setVisible] = useState(false);

  // Instant 1:1 tracking for the pointer dot (no spring lag)
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);

  // Tight, snappy spring for the subtle outer ring
  const xr = useSpring(x, { stiffness: 1200, damping: 65, mass: 0.15 });
  const yr = useSpring(y, { stiffness: 1200, damping: 65, mass: 0.15 });

  useEffect(() => {
    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqSmall = window.matchMedia("(max-width: 768px)");
    const update = () => setEnabled(!(mqReduce.matches || mqSmall.matches));
    update();
    mqReduce.addEventListener?.("change", update);
    mqSmall.addEventListener?.("change", update);
    return () => {
      mqReduce.removeEventListener?.("change", update);
      mqSmall.removeEventListener?.("change", update);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let shown = false;
    const move = (e) => {
      x.set(e.clientX);
      y.set(e.clientY);
      if (!shown) {
        shown = true;
        setVisible(true);
      }
    };
    const leave = () => {
      shown = false;
      setVisible(false);
    };
    window.addEventListener("mousemove", move, { passive: true });
    document.addEventListener("mouseleave", leave);
    return () => {
      window.removeEventListener("mousemove", move);
      document.removeEventListener("mouseleave", leave);
    };
  }, [enabled, x, y]);

  if (!enabled) return null;

  return (
    <>
      <style>{`
        *, *::before, *::after {
          cursor: none !important;
        }
        .cursor-dot,
        .cursor-ring {
          position: fixed;
          top: 0;
          left: 0;
          pointer-events: none;
          z-index: 99999;
          border-radius: 50%;
          will-change: transform;
          transition: opacity 0.12s ease;
        }
        .cursor-dot {
          width: 8px;
          height: 8px;
          background: #ffffff;
        }
        .cursor-ring {
          width: 32px;
          height: 32px;
          border: 2px solid rgba(255, 255, 255, 0.5);
          background: transparent;
        }
      `}</style>

      <motion.div
        aria-hidden
        style={{
          x,
          y,
          translateX: "-50%",
          translateY: "-50%",
          opacity: visible ? 1 : 0,
        }}
        className="cursor-dot"
      />
      <motion.div
        aria-hidden
        style={{
          x: xr,
          y: yr,
          translateX: "-50%",
          translateY: "-50%",
          opacity: visible ? 1 : 0,
        }}
        className="cursor-ring"
      />
    </>
  );
};

export default CustomCursor;
