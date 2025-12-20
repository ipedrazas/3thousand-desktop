import { useSettingsStore } from '../../stores/settingsStore';
import { Editor as WysiwygEditor } from './Editor';
import { SplitEditor } from './SplitEditor';
import { ObsidianEditor } from './ObsidianEditor';

export function Editor() {
  const { editorMode } = useSettingsStore();

  switch (editorMode) {
    case 'split':
      return <SplitEditor />;
    case 'obsidian':
      return <ObsidianEditor />;
    case 'wysiwyg':
    default:
      return <WysiwygEditor />;
  }
}
