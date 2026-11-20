"use client";

import { createContext, useContext, useState } from "react";

type Theme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);


export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // The layout script applies the saved theme before paint. Avoid reading browser
  // state during render or synchronizing it through an effect.
  const [theme, setTheme] = useState<Theme>("light");


  function toggleTheme() {
    const currentTheme: Theme = document.documentElement.classList.contains("dark")
      ? "dark"
      : "light";
    const nextTheme: Theme = currentTheme === "light" ? "dark" : "light";

    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    localStorage.setItem("orbe-theme", nextTheme);
    setTheme(nextTheme);
  }


  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}


export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme deve ser utilizado dentro de ThemeProvider");
  }
  return context;
}
