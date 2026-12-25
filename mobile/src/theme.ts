import { useColorScheme } from "react-native";

// The site's colors (app/globals.css), light and dark.
const light = {
  bg: "#f4f3f1",
  surface: "#ffffff",
  border: "#e1ded9",
  text: "#1d1c1a",
  muted: "#4f4b46",
  active: "#2a2826",
  accent: "#cf9a66",
};
const dark: typeof light = {
  bg: "#151413",
  surface: "#1e1d1b",
  border: "#36332f",
  text: "#edebe7",
  muted: "#aba69f",
  active: "#d9ae7f",
  accent: "#cf9a66",
};

export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}
