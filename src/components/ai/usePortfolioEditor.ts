import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';

export function isWebLink(value: string) {
  return /^https?:\/\//i.test(value) && URL.canParse(value);
}

export function usePortfolioEditor(
  onChange: (markdown: string) => void,
  onSelect: (selected: boolean) => void
) {
  return useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        trailingNode: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: {
          autolink: false,
          openOnClick: false,
          isAllowedUri: (url, { defaultValidate }) => isWebLink(url) && defaultValidate(url),
        },
      }),
      Markdown,
    ],
    editorProps: {
      attributes: { class: 'ai-rich-editor', role: 'textbox', 'aria-multiline': 'true' },
      handleKeyDown(view, event) {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing || view.composing)
          return false;
        event.preventDefault();
        view.dom.closest('form')?.requestSubmit();
        return true;
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getMarkdown()),
    onSelectionUpdate: ({ editor }) => onSelect(!editor.state.selection.empty),
  });
}
