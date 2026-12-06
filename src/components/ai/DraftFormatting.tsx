import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import { Bold, Italic, Link } from 'lucide-react';
import { isWebLink } from './usePortfolioEditor';

export default function DraftFormatting({ editor }: { editor: Editor }) {
  const [editingLink, setEditingLink] = useState(false);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState('');

  const formatting = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
    }),
  });

  function block(style: string) {
    const chain = editor.chain().focus(undefined, { scrollIntoView: false });
    const isList = editor.isActive('orderedList') || editor.isActive('bulletList');
    if (isList && /^h[123]$/.test(style)) chain.clearNodes();
    switch (style) {
      case 'text':
        chain.clearNodes().run();
        break;
      case 'h1':
        chain.setHeading({ level: 1 }).run();
        break;
      case 'h2':
        chain.setHeading({ level: 2 }).run();
        break;
      case 'h3':
        chain.setHeading({ level: 3 }).run();
        break;
      case 'ordered':
        chain.toggleOrderedList().run();
        break;
      case 'bullet':
        chain.toggleBulletList().run();
        break;
    }
    editor.commands.setTextSelection(editor.state.selection.to);
  }

  function applyLink() {
    const url = link.trim();
    if (!isWebLink(url)) {
      setLinkError('Enter a link beginning with https:// or http://.');
      return;
    }
    editor
      .chain()
      .focus()
      .setLink({ href: new URL(url).href })
      .run();
    setEditingLink(false);
  }

  return (
    <div className="ai-draft-tools" role="group" aria-label="Selected text formatting">
      <div className="ai-draft-buttons">
        <button
          type="button"
          aria-label="Add link"
          title="Add link"
          aria-expanded={editingLink}
          onClick={() => {
            setLink(editor.getAttributes('link').href ?? '');
            setLinkError('');
            setEditingLink(!editingLink);
          }}
        >
          <Link size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Bold"
          aria-pressed={formatting.bold}
          title="Bold"
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Italic"
          aria-pressed={formatting.italic}
          title="Italic"
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic size={16} aria-hidden="true" />
        </button>
        <select aria-label="Text style" value="" onChange={(event) => block(event.target.value)}>
          <option value="" disabled>
            Text style
          </option>
          <option value="text">Text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="ordered">Numbered list</option>
          <option value="bullet">Bulleted list</option>
        </select>
      </div>
      {editingLink && (
        <div className="ai-draft-link">
          <input
            aria-label="Link URL"
            type="text"
            inputMode="url"
            placeholder="https://example.com"
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setLinkError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                applyLink();
              }
            }}
          />
          <button type="button" onClick={applyLink}>
            Apply link
          </button>
          {linkError && <small role="alert">{linkError}</small>}
        </div>
      )}
    </div>
  );
}
