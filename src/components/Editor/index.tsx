import { useSettingsStore } from "../../stores/settingsStore";
import { ManuscriptEditor } from "./ManuscriptEditor";
import { SplitEditor } from "./SplitEditor";

export function Editor() {
  const { editorMode } = useSettingsStore();

  switch (editorMode) {
    case "split":
      return <SplitEditor />;
    case "obsidian":
      return <ManuscriptEditor variant="obsidian" />;
    case "wysiwyg":
    default:
      return <ManuscriptEditor variant="rich" />;
  }
}
