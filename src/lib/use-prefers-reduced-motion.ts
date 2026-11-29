"use client";

import React from "react";

export function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = React.useState(true);

  React.useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  return reducedMotion;
}
