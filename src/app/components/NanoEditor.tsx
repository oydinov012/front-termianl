import React, { useEffect, useRef, useState } from 'react';
import type { NanoEvent, Theme } from '../types';

export interface NanoSaveResult {
  ok: boolean;
  message: string;
}

interface NanoEditorProps {
  file: NanoEvent;
  theme: Theme;
  fontSize: number;
  onSave: (content: string) => Promise<NanoSaveResult>;
  onClose: () => void;
}

const COLORS = {
  dark: { bg: '#0A0A0A', fg: '#E0E0E0', barBg: '#E0E0E0', barFg: '#0A0A0A', err: '#FF5555' },
  light: { bg: '#FAFAF7', fg: '#1E1E1E', barBg: '#1E1E1E', barFg: '#FAFAF7', err: '#C62828' },
};

const SHORTCUTS: [string, string][] = [
  ['^O', 'Saqlash'],
  ['^X', 'Chiqish'],
  ['^K', 'Qatorni kesish'],
  ['^U', 'Joylash'],
];

export const NanoEditor: React.FC<NanoEditorProps> = ({ file, theme, fontSize, onSave, onClose }) => {
  const c = COLORS[theme] ?? COLORS.dark;
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [content, setContent] = useState(file.content ?? '');
  const [savedContent, setSavedContent] = useState(file.content ?? '');
  const [status, setStatus] = useState<{ text: string; error?: boolean }>(() => {
    if (!file.writable) return { text: '[ File is unwritable ]', error: true };
    if (!file.exists) return { text: '[ New File ]' };
    return { text: `[ Read ${(file.content ?? '').split('\n').length} lines ]` };
  });
  const [askExit, setAskExit] = useState(false);
  const [saving, setSaving] = useState(false);
  const cutBuffer = useRef('');

  const modified = content !== savedContent;

  useEffect(() => {
    const ta = textRef.current;
    if (ta) {
      ta.focus();
      ta.setSelectionRange(0, 0);
    }
  }, []);

  const save = async (): Promise<boolean> => {
    if (saving) return false;
    setSaving(true);
    try {
      const res = await onSave(content);
      setStatus({ text: res.message, error: !res.ok });
      if (res.ok) setSavedContent(content);
      return res.ok;
    } finally {
      setSaving(false);
    }
  };

  /** Matnni kursor joyiga qo'yadi (brauzer undo tarixini saqlagan holda) */
  const insertAtCursor = (ta: HTMLTextAreaElement, text: string) => {
    ta.focus();
    if (!document.execCommand('insertText', false, text)) {
      ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
      setContent(ta.value);
    }
  };

  const cutLine = (ta: HTMLTextAreaElement) => {
    const value = ta.value;
    const pos = ta.selectionStart;
    const start = value.lastIndexOf('\n', pos - 1) + 1;
    let end = value.indexOf('\n', pos);
    end = end === -1 ? value.length : end + 1;
    cutBuffer.current = value.slice(start, end);
    ta.setSelectionRange(start, end);
    if (!document.execCommand('delete')) {
      ta.setRangeText('', start, end, 'start');
      setContent(ta.value);
    }
  };

  const handleKeyDown = async (e: React.KeyboardEvent) => {
    const ta = textRef.current;
    if (!ta) return;
    const key = e.key.toLowerCase();

    // "Save modified buffer?" savoli
    if (askExit) {
      e.preventDefault();
      if (key === 'y') {
        if (await save()) onClose();
        else setAskExit(false);
      } else if (key === 'n') {
        onClose();
      } else if ((e.ctrlKey && key === 'c') || key === 'escape') {
        setAskExit(false);
        setStatus({ text: '[ Cancelled ]' });
      }
      return;
    }

    if (e.ctrlKey && !e.altKey) {
      if (key === 'o' || key === 's') {
        e.preventDefault();
        save();
      } else if (key === 'x') {
        e.preventDefault();
        if (modified) setAskExit(true);
        else onClose();
      } else if (key === 'k') {
        e.preventDefault();
        cutLine(ta);
      } else if (key === 'u') {
        e.preventDefault();
        if (cutBuffer.current) insertAtCursor(ta, cutBuffer.current);
      }
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor(ta, '\t');
    }
  };

  const bar = (text: React.ReactNode, extra?: React.CSSProperties) => (
    <div style={{ background: c.barBg, color: c.barFg, padding: '1px 8px', whiteSpace: 'pre', ...extra }}>{text}</div>
  );

  return (
    <div
      onKeyDown={handleKeyDown}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 5,
        display: 'flex',
        flexDirection: 'column',
        background: c.bg,
        color: c.fg,
        fontFamily: '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace',
        fontSize,
      }}
    >
      {bar(
        <span style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>  GNU nano 7.2</span>
          <span>{file.display}</span>
          <span>{modified ? 'Modified  ' : '          '}</span>
        </span>
      )}

      <textarea
        ref={textRef}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        style={{
          flex: 1,
          background: c.bg,
          color: c.fg,
          border: 'none',
          outline: 'none',
          resize: 'none',
          padding: '6px 8px',
          font: 'inherit',
          lineHeight: 1.4,
          tabSize: 4,
          caretColor: c.fg,
        }}
      />

      {/* Holat qatori */}
      <div style={{ textAlign: 'center', minHeight: '1.4em' }}>
        {askExit ? (
          bar('Save modified buffer?   Y Yes   N No   ^C Cancel', { textAlign: 'left' })
        ) : status.text ? (
          <span
            style={{
              background: status.error ? c.err : c.barBg,
              color: status.error ? '#FFF' : c.barFg,
              padding: '0 6px',
            }}
          >
            {saving ? '[ Saqlanmoqda... ]' : status.text}
          </span>
        ) : null}
      </div>

      {/* Qisqa tugmalar */}
      <div style={{ display: 'flex', gap: 24, padding: '2px 8px 4px', flexWrap: 'wrap' }}>
        {SHORTCUTS.map(([k, label]) => (
          <span key={k}>
            <span style={{ background: c.barBg, color: c.barFg, padding: '0 2px' }}>{k}</span> {label}
          </span>
        ))}
      </div>
    </div>
  );
};

export default NanoEditor;
