/**
 * Colors for roles, so a theme fits every chart. `ink` is the five shades from
 * faint to strong; leave it out to use the terminal's own dim, normal and bold.
 */
export type Theme = {
  ink?: readonly [string, string, string, string, string];
  accent?: string;
  title?: string;
  series?: readonly string[];
};

export const themes = {
  /** The terminal's own colors. */
  mono: {} as Theme,
  night: {
    ink: ["#39415a", "#69738f", "#9aa5c1", "#d0daf0", "#ffffff"],
    accent: "#00e1ff",
  },
  paper: {
    ink: ["#c9c8bd", "#94968b", "#62685f", "#343a35", "#0b0f0c"],
    accent: "#1f7a45",
  },
  phosphor: {
    ink: ["#0f4a24", "#1b7a3c", "#2fb35a", "#5be38a", "#b9ffd0"],
    accent: "#f4ffb0",
  },
  amber: {
    ink: ["#4d2f00", "#8a5600", "#cc8200", "#ffb000", "#ffdf8f"],
    accent: "#ffffff",
  },
  print: {
    ink: ["#3f3b52", "#726d8c", "#a29dbb", "#d8d4ea", "#ffffff"],
    accent: "#ffd84d",
    series: ["#5cc8ff", "#ff7ab6", "#ffd166", "#7ee0a1", "#b79cff", "#ff9f6b"],
  },
} satisfies Record<string, Theme>;

export type ThemeName = keyof typeof themes;
export const themeNames = Object.keys(themes) as ThemeName[];
