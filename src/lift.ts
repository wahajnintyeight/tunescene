import { createContext } from "react";

// How far down the screen a page starts, when something sits above it. Without
// it, the keyboard is measured from the wrong place and covers the page.
export const Lift = createContext(0);
