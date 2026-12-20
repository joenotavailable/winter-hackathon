// Pick the closest studio template for a quick invite, preserving its artwork.
import { templates } from "../lib/design";
import { themes } from "../components/Artwork";

export function startingTemplate(details) {
  const theme = themes.find((t) => t.id === details.theme);
  if (theme?.festival) return theme;
  if (!details.title) return templates[0];
  return theme ? { id: theme.id, hero: theme.name, color: theme.paper, name: details.title } : templates[0];
}
