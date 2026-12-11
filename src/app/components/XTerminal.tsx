import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Terminal, ITheme } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import type { PromptColor, TerminalSettings } from '../types';

// ==========================================
// Mavzular va ranglar
// ==========================================
const THEMES: Record<'dark' | 'light', ITheme> = {
  dark: {
    background: '#0A0A0A',
    foreground: '#E0E0E0',
    cursor: '#39FF14',
    cursorAccent: '#0A0A0A',
    selectionBackground: 'rgba(57, 255, 20, 0.3)',
    green: '#39FF14',
    brightGreen: '#7CFF5B',
    blue: '#4FA3FF',
    brightBlue: '#7DBBFF',
  },
  light: {
    background: '#FAFAF7',
    foreground: '#1E1E1E',
    cursor: '#1E1E1E',
    cursorAccent: '#FAFAF7',
    selectionBackground: 'rgba(0, 120, 215, 0.25)',
    black: '#1E1E1E',
    red: '#C62828',
    green: '#1B7A1B',
    yellow: '#8A6D00',
    blue: '#1565C0',
    magenta: '#8E24AA',
    cyan: '#00838F',
    white: '#5F5F5F',
    brightBlack: '#6B6B6B',
    brightRed: '#D32F2F',
    brightGreen: '#2E7D32',
    brightYellow: '#9E7C00',
    brightBlue: '#1976D2',
    brightMagenta: '#9C27B0',
    brightCyan: '#00897B',
    brightWhite: '#1E1E1E',
  },
};

const PROMPT_SGR: Record<PromptColor, string> = {
  green: '32',
  blue: '34',
  yellow: '33',
  cyan: '36',
  magenta: '35',
  white: '37',
  red: '31',
};

/** "ali@termina:~/tasks/5$ " → rangli prompt */
function colorizePrompt(prompt: string, color: PromptColor): string {
  const m = prompt.match(/^([^:]+):(.*?)([$#] ?)$/);
  if (!m) return prompt;
  return `\x1b[1;${PROMPT_SGR[color] ?? '32'}m${m[1]}\x1b[0m:\x1b[1;34m${m[2]}\x1b[0m${m[3]}`;
}

function commonPrefix(items: string[]): string {
  if (items.length === 0) return '';
  let prefix = items[0];
  for (const item of items.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < item.length && prefix[i] === item[i]) i++;
    prefix = prefix.slice(0, i);
  }
  return prefix;
}

// ==========================================
// Komponent interfeysi
// ==========================================
export interface XTerminalHandle {
  /** Matnni terminalga yozadi (ANSI ranglar bilan) */
  write(text: string): void;
  /** Keyingi chiqadigan prompt matnini o'rnatadi */
  setPrompt(prompt: string): void;
  clear(): void;
  setHistory(lines: string[]): void;
  clearHistory(): void;
  /** Kiritilayotgan belgilarni ko'rsatmasdan bitta qator o'qiydi. Ctrl+C → null */
  readSecret(label: string): Promise<string | null>;
  focus(): void;
}

interface XTerminalProps {
  initialPrompt: string;
  settings: TerminalSettings;
  banner?: string;
  /** Buyruqni bajaradi. Promise tugagach yangi prompt chiqadi */
  onCommand: (line: string) => Promise<void>;
  /** Tab: kursorgacha bo'lgan qator uchun variantlar */
  onComplete: (line: string) => Promise<string[]>;
}

type Mode = 'line' | 'busy' | 'secret';

export const XTerminal = forwardRef<XTerminalHandle, XTerminalProps>(function XTerminal(
  { initialPrompt, settings, banner, onCommand, onComplete },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);

  // Tashqaridan o'zgaradigan qiymatlar ref'da: xterm handler'lari qayta ulanmasin
  const callbacks = useRef({ onCommand, onComplete });
  callbacks.current = { onCommand, onComplete };
  const promptColorRef = useRef<PromptColor>(settings.prompt_color);
  promptColorRef.current = settings.prompt_color;

  // Qator muharriri holati
  const st = useRef({
    mode: 'line' as Mode,
    ready: false, // birinchi prompt chiqdimi
    prompt: initialPrompt,
    activePrompt: initialPrompt, // ekranda turgan prompt (o'lchami uchun)
    buffer: '',
    cursor: 0,
    renderedCursor: 0,
    history: [] as string[],
    histIndex: 0,
    draft: '',
    lastTabLine: null as string | null,
    tabSeq: 0,
    pending: [] as string[],
    secret: '',
    secretResolve: null as ((value: string | null) => void) | null,
  });

  // ------------------------------------------
  // Chizish (bir necha qatorga o'ralgan kiritishni ham to'g'ri qayta chizadi)
  // ------------------------------------------
  const render = () => {
    const term = termRef.current;
    if (!term) return;
    const s = st.current;
    const cols = term.cols;
    const plen = s.activePrompt.length;

    let out = '';
    const curRow = Math.floor((plen + s.renderedCursor) / cols);
    if (curRow > 0) out += `\x1b[${curRow}A`;
    out += '\r\x1b[J' + colorizePrompt(s.activePrompt, promptColorRef.current) + s.buffer;

    const endPos = plen + s.buffer.length;
    if (endPos > 0 && endPos % cols === 0) out += '\r\n';
    const target = plen + s.cursor;
    const up = Math.floor(endPos / cols) - Math.floor(target / cols);
    if (up > 0) out += `\x1b[${up}A`;
    out += '\r';
    if (target % cols > 0) out += `\x1b[${target % cols}C`;

    s.renderedCursor = s.cursor;
    term.write(out);
  };

  /** Yangi prompt chiqaradi (oldingi chiqish yangi qator bilan tugamagan bo'lsa, qator tashlaydi) */
  const showPrompt = () => {
    const term = termRef.current;
    if (!term) return;
    term.write('\x1b[0m', () => {
      const s = st.current;
      if (term.buffer.active.cursorX !== 0) term.write('\r\n');
      s.mode = 'line';
      s.ready = true;
      s.buffer = '';
      s.cursor = 0;
      s.renderedCursor = 0;
      s.histIndex = s.history.length;
      s.draft = '';
      s.lastTabLine = null;
      s.activePrompt = s.prompt;
      render();
      // Bir necha qator joylashtirilgan bo'lsa, navbatdagisini bajaramiz
      const next = s.pending.shift();
      if (next !== undefined) {
        s.buffer = next;
        s.cursor = next.length;
        render();
        submit();
      }
    });
  };

  const setLine = (text: string, cursor = text.length) => {
    const s = st.current;
    s.buffer = text;
    s.cursor = Math.max(0, Math.min(cursor, text.length));
    render();
  };

  const insert = (text: string) => {
    const s = st.current;
    setLine(s.buffer.slice(0, s.cursor) + text + s.buffer.slice(s.cursor), s.cursor + text.length);
  };

  const submit = async () => {
    const term = termRef.current!;
    const s = st.current;
    const line = s.buffer;
    // Kursorni qator oxiriga qo'yib, yangi qatorga o'tamiz
    s.cursor = line.length;
    render();
    term.write('\r\n');

    if (!line.trim()) {
      showPrompt();
      return;
    }
    if (!line.startsWith(' ') && s.history[s.history.length - 1] !== line) s.history.push(line);

    s.mode = 'busy';
    try {
      await callbacks.current.onCommand(line);
    } catch (err) {
      term.write(`\x1b[31m${err instanceof Error ? err.message : String(err)}\x1b[0m\r\n`);
    }
    showPrompt();
  };

  // ------------------------------------------
  // Tab: backend'dan variantlar olib, so'zni to'ldiradi
  // ------------------------------------------
  const complete = async () => {
    const term = termRef.current!;
    const s = st.current;
    const left = s.buffer.slice(0, s.cursor);
    const right = s.buffer.slice(s.cursor);
    const seq = ++s.tabSeq;

    let matches: string[];
    try {
      matches = await callbacks.current.onComplete(left);
    } catch {
      return;
    }
    // Javob kelguncha foydalanuvchi yozishda davom etgan bo'lsa, eskirgan javobni tashlaymiz
    if (seq !== s.tabSeq || s.mode !== 'line' || s.buffer.slice(0, s.cursor) !== left) return;

    const word = left.slice(left.lastIndexOf(' ') + 1);
    const base = left.slice(0, left.length - word.length);
    const unique = Array.from(new Set(matches));

    if (unique.length === 0) {
      term.write('\x07');
      return;
    }

    if (unique.length === 1) {
      const m = unique[0];
      const suffix = m.endsWith('/') || right.startsWith(' ') ? '' : ' ';
      setLine(base + m + suffix + right, base.length + m.length + suffix.length);
      s.lastTabLine = null;
      return;
    }

    const prefix = commonPrefix(unique);
    if (prefix.length > word.length) {
      setLine(base + prefix + right, base.length + prefix.length);
      s.lastTabLine = null;
      return;
    }

    // Ikkinchi Tab bosilganda variantlar ro'yxatini ko'rsatamiz (bash kabi)
    if (s.lastTabLine !== s.buffer) {
      s.lastTabLine = s.buffer;
      term.write('\x07');
      return;
    }
    s.lastTabLine = null;

    const head = word.slice(0, word.lastIndexOf('/') + 1);
    const names = unique.map((m) => (head && m.startsWith(head) ? m.slice(head.length) : m));
    const width = Math.max(...names.map((n) => n.length)) + 2;
    const perRow = Math.max(1, Math.floor(term.cols / width));
    let listing = '';
    names.forEach((n, i) => {
      const colored = n.endsWith('/') ? `\x1b[1;34m${n}\x1b[0m` : n;
      listing += colored + ' '.repeat(width - n.length);
      if ((i + 1) % perRow === 0 || i === names.length - 1) listing += '\r\n';
    });

    // Kursorni kiritish oxiriga o'tkazib, ro'yxatni chiqaramiz va promptni qayta chizamiz
    const cursor = s.cursor;
    s.cursor = s.buffer.length;
    render();
    term.write('\r\n' + listing);
    s.renderedCursor = 0;
    s.cursor = cursor;
    render();
  };

  // ------------------------------------------
  // Klaviatura
  // ------------------------------------------
  const wordLeft = (text: string, pos: number) => {
    let i = pos;
    while (i > 0 && text[i - 1] === ' ') i--;
    while (i > 0 && text[i - 1] !== ' ') i--;
    return i;
  };
  const wordRight = (text: string, pos: number) => {
    let i = pos;
    while (i < text.length && text[i] === ' ') i++;
    while (i < text.length && text[i] !== ' ') i++;
    return i;
  };

  const handleSecret = (data: string) => {
    const term = termRef.current!;
    const s = st.current;
    const finish = (value: string | null) => {
      const resolve = s.secretResolve;
      s.secretResolve = null;
      s.secret = '';
      s.mode = 'busy';
      resolve?.(value);
    };
    for (const ch of data) {
      if (ch === '\r' || ch === '\n') {
        term.write('\r\n');
        finish(s.secret);
        return;
      }
      if (ch === '\x03') {
        term.write('^C\r\n');
        finish(null);
        return;
      }
      if (ch === '\x7f' || ch === '\b') s.secret = s.secret.slice(0, -1);
      else if (ch === '\x15') s.secret = '';
      else if (ch >= ' ') s.secret += ch;
    }
  };

  const handleData = (data: string) => {
    const term = termRef.current!;
    const s = st.current;

    if (s.mode === 'secret') return handleSecret(data);
    if (s.mode === 'busy') {
      if (data === '\x03') term.write('^C');
      return;
    }

    if (data !== '\t') s.lastTabLine = null;

    switch (data) {
      case '\r':
        submit();
        return;
      case '\t':
        complete();
        return;
      case '\x7f':
      case '\b':
        if (s.cursor > 0) setLine(s.buffer.slice(0, s.cursor - 1) + s.buffer.slice(s.cursor), s.cursor - 1);
        return;
      case '\x1b[3~':
        if (s.cursor < s.buffer.length) setLine(s.buffer.slice(0, s.cursor) + s.buffer.slice(s.cursor + 1), s.cursor);
        return;
      case '\x1b[D':
      case '\x02':
        if (s.cursor > 0) setLine(s.buffer, s.cursor - 1);
        return;
      case '\x1b[C':
      case '\x06':
        if (s.cursor < s.buffer.length) setLine(s.buffer, s.cursor + 1);
        return;
      case '\x1b[1;5D':
      case '\x1bb':
        setLine(s.buffer, wordLeft(s.buffer, s.cursor));
        return;
      case '\x1b[1;5C':
      case '\x1bf':
        setLine(s.buffer, wordRight(s.buffer, s.cursor));
        return;
      case '\x1b[H':
      case '\x1bOH':
      case '\x1b[1~':
      case '\x01':
        setLine(s.buffer, 0);
        return;
      case '\x1b[F':
      case '\x1bOF':
      case '\x1b[4~':
      case '\x05':
        setLine(s.buffer, s.buffer.length);
        return;
      case '\x1b[A':
      case '\x10':
        if (s.histIndex > 0) {
          if (s.histIndex === s.history.length) s.draft = s.buffer;
          s.histIndex--;
          setLine(s.history[s.histIndex]);
        }
        return;
      case '\x1b[B':
      case '\x0e':
        if (s.histIndex < s.history.length) {
          s.histIndex++;
          setLine(s.histIndex === s.history.length ? s.draft : s.history[s.histIndex]);
        }
        return;
      case '\x03': // Ctrl+C
        s.cursor = s.buffer.length;
        render();
        term.write('^C\r\n');
        showPrompt();
        return;
      case '\x0c': // Ctrl+L
        term.clear();
        term.write('\x1b[H\x1b[2J');
        s.renderedCursor = 0;
        render();
        return;
      case '\x15': // Ctrl+U
        setLine(s.buffer.slice(s.cursor), 0);
        return;
      case '\x0b': // Ctrl+K
        setLine(s.buffer.slice(0, s.cursor), s.cursor);
        return;
      case '\x17': {
        // Ctrl+W
        const start = wordLeft(s.buffer, s.cursor);
        setLine(s.buffer.slice(0, start) + s.buffer.slice(s.cursor), start);
        return;
      }
    }

    if (data.startsWith('\x1b')) return; // boshqa maxsus tugmalar

    // Oddiy belgi yoki joylashtirilgan (paste) matn
    const lines = data.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const clean = (t: string) => t.replace(/\t/g, ' ').replace(/[\x00-\x1f\x7f]/g, '');
    insert(clean(lines[0]));
    if (lines.length > 1) {
      s.pending.push(...lines.slice(1, -1).map(clean));
      const last = clean(lines[lines.length - 1]);
      if (last) s.pending.push(last);
      submit();
    }
  };

  // ------------------------------------------
  // xterm'ni yaratish
  // ------------------------------------------
  useEffect(() => {
    const term = new Terminal({
      cursorBlink: true,
      convertEol: true,
      fontFamily: '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace',
      fontSize: settings.font_size,
      theme: THEMES[settings.theme] ?? THEMES.dark,
      scrollback: 5000,
      allowProposedApi: false,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(containerRef.current!);
    termRef.current = term;
    fitRef.current = fit;

    // Ctrl+C belgilangan matn bo'lsa nusxa oladi; Ctrl+V brauzerning paste'iga qoldiriladi
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'c' && term.hasSelection()) {
        navigator.clipboard?.writeText(term.getSelection()).catch(() => {});
        return false;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'v') return false;
      if (e.key === 'Tab') e.preventDefault(); // fokus terminaldan chiqib ketmasin
      return true;
    });

    const dataSub = term.onData(handleData);

    const safeFit = () => {
      try {
        fit.fit();
      } catch {
        /* konteyner hali o'lchanmagan */
      }
    };
    safeFit();
    const observer = new ResizeObserver(() => safeFit());
    observer.observe(containerRef.current!);

    if (banner) term.write(banner);
    showPrompt();
    term.focus();

    return () => {
      observer.disconnect();
      dataSub.dispose();
      term.dispose();
      termRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sozlamalar o'zgarganda mavzu va shriftni yangilaymiz
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.theme = THEMES[settings.theme] ?? THEMES.dark;
    if (term.options.fontSize !== settings.font_size) {
      term.options.fontSize = settings.font_size;
      try {
        fitRef.current?.fit();
      } catch {
        /* e'tiborsiz */
      }
    }
    if (st.current.ready && st.current.mode === 'line') render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.theme, settings.font_size, settings.prompt_color]);

  useImperativeHandle(ref, () => ({
    write(text: string) {
      termRef.current?.write(text);
    },
    setPrompt(prompt: string) {
      st.current.prompt = prompt;
    },
    clear() {
      const term = termRef.current;
      if (!term) return;
      term.clear();
      term.write('\x1b[H\x1b[2J');
    },
    setHistory(lines: string[]) {
      const s = st.current;
      s.history = [...lines];
      s.histIndex = s.history.length;
    },
    clearHistory() {
      const s = st.current;
      s.history = [];
      s.histIndex = 0;
    },
    readSecret(label: string) {
      const s = st.current;
      return new Promise<string | null>((resolve) => {
        termRef.current?.write(label);
        s.secret = '';
        s.secretResolve = resolve;
        s.mode = 'secret';
        termRef.current?.focus();
      });
    },
    focus() {
      termRef.current?.focus();
    },
  }));

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        padding: '8px 4px 4px 10px',
        boxSizing: 'border-box',
        background: (THEMES[settings.theme] ?? THEMES.dark).background as string,
      }}
    />
  );
});

export default XTerminal;
