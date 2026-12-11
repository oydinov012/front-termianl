import React, { useEffect, useRef, useState } from 'react';
import { Box, Drawer, IconButton, MenuItem, TextField, Typography, Tooltip, CircularProgress } from '@mui/material';
import { Bot, Plus, Send, Trash2, X } from 'lucide-react';
import api, { API_BASE_URL, errorText, refreshAccessToken, tokens } from '../config/api';
import type { ChatMessage } from '../types';

interface Session {
  id: number;
  title: string;
}

/**
 * AI javobini oqim (SSE) ko'rinishida o'qiydi.
 * EventSource faqat GET qiladi, shuning uchun fetch + getReader ishlatiladi.
 */
async function streamAssistant(
  message: string,
  sessionId: number | null,
  handlers: { onStart: (id: number) => void; onDelta: (text: string) => void }
): Promise<void> {
  const send = () =>
    fetch(`${API_BASE_URL}/api/assistant/messages/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.access ?? ''}` },
      body: JSON.stringify({ message, session_id: sessionId, stream: true }),
    });

  let res = await send();
  if (res.status === 401) {
    await refreshAccessToken();
    res = await send();
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    if (res.status === 429) throw new Error(data?.detail || 'Bugungi AI limiti tugadi.');
    throw new Error(data?.detail || data?.message?.[0] || `Server xatosi (${res.status})`);
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      let event = 'message';
      const dataLines: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
      }
      if (!dataLines.length) continue;
      const payload = JSON.parse(dataLines.join('\n'));
      if (event === 'start') handlers.onStart(payload.session_id);
      else if (event === 'delta') handlers.onDelta(payload.text ?? '');
      else if (event === 'error') throw new Error(payload.detail || 'AI xatosi');
    }
  }
}

export const AssistantPanel: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const loadSessions = async () => {
    try {
      const res = await api.get<{ sessions: Session[] }>('/api/assistant/sessions/');
      setSessions(res.data.sessions);
      return res.data.sessions;
    } catch {
      return [];
    }
  };

  const openSession = async (id: number | null) => {
    setSessionId(id);
    setError('');
    if (id === null) {
      setMessages([]);
      return;
    }
    try {
      const res = await api.get<{ messages: ChatMessage[] }>(`/api/assistant/sessions/${id}/messages/`);
      setMessages(res.data.messages);
    } catch (err) {
      setError(errorText(err, "Suhbatni yuklab bo'lmadi."));
    }
  };

  // Panel birinchi ochilganda oxirgi suhbatni yuklaymiz
  const loaded = useRef(false);
  useEffect(() => {
    if (!open || loaded.current) return;
    loaded.current = true;
    loadSessions().then((list) => {
      if (list.length) openSession(list[0].id);
    });
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setError('');
    setBusy(true);
    setMessages((m) => [...m, { role: 'user', content: text }, { role: 'assistant', content: '' }]);

    const appendToLast = (delta: string) =>
      setMessages((m) => {
        const copy = [...m];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = { ...last, content: last.content + delta };
        return copy;
      });

    try {
      const isNew = sessionId === null;
      await streamAssistant(text, sessionId, { onStart: setSessionId, onDelta: appendToLast });
      if (isNew) loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik');
      // Bo'sh qolgan javob pufakchasini olib tashlaymiz
      setMessages((m) => (m[m.length - 1]?.content ? m : m.slice(0, -1)));
    } finally {
      setBusy(false);
    }
  };

  const deleteSession = async () => {
    if (sessionId === null) return;
    try {
      await api.delete(`/api/assistant/sessions/${sessionId}/messages/`);
      const list = await loadSessions();
      openSession(list[0]?.id ?? null);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      variant="persistent"
      PaperProps={{ sx: { width: 380, bgcolor: '#101010', borderLeft: '1px solid rgba(57, 255, 20, 0.2)' } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.2, borderBottom: '1px solid #222' }}>
        <Bot size={18} color="#39FF14" />
        <Typography sx={{ color: '#39FF14', fontWeight: 600, flex: 1 }}>AI yordamchi</Typography>
        <Tooltip title="Yangi suhbat">
          <IconButton size="small" onClick={() => openSession(null)}>
            <Plus size={16} color="#B0B0B0" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Suhbatni o'chirish">
          <span>
            <IconButton size="small" onClick={deleteSession} disabled={sessionId === null || busy}>
              <Trash2 size={16} color="#B0B0B0" />
            </IconButton>
          </span>
        </Tooltip>
        <IconButton size="small" onClick={onClose}>
          <X size={16} color="#B0B0B0" />
        </IconButton>
      </Box>

      {sessions.length > 0 && (
        <Box sx={{ px: 2, pt: 1.5 }}>
          <TextField
            select
            size="small"
            fullWidth
            value={sessionId ?? ''}
            onChange={(e) => openSession(Number(e.target.value))}
            disabled={busy}
            SelectProps={{ displayEmpty: true }}
          >
            <MenuItem value="" disabled>
              Yangi suhbat
            </MenuItem>
            {sessions.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.title || `Suhbat #${s.id}`}
              </MenuItem>
            ))}
          </TextField>
        </Box>
      )}

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {messages.length === 0 && (
          <Typography variant="body2" sx={{ color: '#666', textAlign: 'center', mt: 4 }}>
            Linux buyruqlari haqida so'rang.
            <br />
            Masalan: «ls -la nima qiladi?»
          </Typography>
        )}
        {messages.map((m, i) => (
          <Box
            key={m.id ?? `local-${i}`}
            sx={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '88%',
              px: 1.5,
              py: 1,
              borderRadius: 2,
              bgcolor: m.role === 'user' ? 'rgba(57, 255, 20, 0.12)' : '#1C1C1C',
              color: '#E8E8E8',
              fontSize: '0.88rem',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {m.content || <CircularProgress size={12} sx={{ color: '#39FF14' }} />}
          </Box>
        ))}
        {error && (
          <Typography variant="body2" sx={{ color: '#FF6B6B' }}>
            {error}
          </Typography>
        )}
        <div ref={endRef} />
      </Box>

      <Box
        component="form"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          send();
        }}
        sx={{ display: 'flex', gap: 1, p: 1.5, borderTop: '1px solid #222' }}
      >
        <TextField
          size="small"
          fullWidth
          multiline
          maxRows={5}
          placeholder="Savolingizni yozing..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <IconButton type="submit" disabled={busy || !input.trim()} sx={{ color: '#39FF14' }}>
          <Send size={18} />
        </IconButton>
      </Box>
    </Drawer>
  );
};

export default AssistantPanel;
