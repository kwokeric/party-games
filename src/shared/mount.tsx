import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

/** Renders a page's root component into its <div id="root">. */
export function mount(app: ReactNode) {
  const el = document.getElementById("root");
  if (!el) throw new Error('Missing <div id="root"> on the page.');
  createRoot(el).render(<StrictMode>{app}</StrictMode>);
}
