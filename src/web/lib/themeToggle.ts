import { createContext, useContext } from "react";
import { applyTheme, type Theme } from "../theme";

/** Switches the theme at once and remembers it. A page outside the app, such as a fixture, only switches what it shows. */
export const ThemeSwitchContext = createContext<(theme: Theme) => void>(applyTheme);

export function useThemeSwitch(): (theme: Theme) => void {
  return useContext(ThemeSwitchContext);
}
