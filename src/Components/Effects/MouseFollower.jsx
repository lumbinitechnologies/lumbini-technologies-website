import React, { useEffect, useState } from 'react';
import { motion, useSpring } from 'framer-motion';

// A lightweight, global mouse-follow glow. Hidden on mobile and respects reduced motion.
const MouseFollower = () => {
  const [enabled, setEnabled] = useState(false);
  const mouseX = useSpring(-200, { stiffness: 700, damping: 45, mass: 0.15 });
  const mouseY = useSpring(-200, { stiffness: 700, damping: 45, mass: 0.15 });

  useEffect(() => {
    try {
      const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
      const mqSmall = window.matchMedia('(max-width: 768px)');
      const updatePref = () => setEnabled(!(mqReduce.matches || mqSmall.matches));
      updatePref();
      mqReduce.addEventListener?.('change', updatePref);
      mqSmall.addEventListener?.('change', updatePref);
      return () => {
        mqReduce.removeEventListener?.('change', updatePref);
        mqSmall.removeEventListener?.('change', updatePref);
      };
    } catch {
      // no-op
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const handleMove = (e) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
    };
  }, [enabled, mouseX, mouseY]);

  if (!enabled) return null;

  return (
    <motion.div
      className="cursor-glow"
      style={{
        x: mouseX,
        y: mouseY,
      }}
      aria-hidden
    />
  );
};

export default MouseFollower;



