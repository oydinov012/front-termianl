import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Card, CardContent, Snackbar, Typography } from '@mui/material';
import { Folder, Terminal as TerminalIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import api, { errorText, tokens } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { UserProfileHeader } from '../components/UserProfileHeader';
import { TaskPanel } from '../components/TaskPanel';
import { NanoEditor, NanoSaveResult } from '../components/NanoEditor';
import { XTerminal, XTerminalHandle } from '../components/XTerminal';
import { AssistantPanel } from '../components/AssistantPanel';
import { DeleteAccountDialog, ProfileDialog, SettingsDialog, TaskResultDialog } from '../components/Dialogs';
import FileListVisualizer from '../components/FileListVisualizer';
import {
  DEFAULT_SETTINGS,
  NanoEvent,
  NanoSaveResponse,
  OutputChunk,
  Profile,
  Task,
  TaskProgress,
  TaskResultEvent,
  TerminalEvent,
  TerminalResponse,
  TerminalSettings,
} from '../types';

const BANNER =
  '\x1b[1;32mTermina\x1b[0m — Linux terminal trenajyori\r\n' +
  "\x1b[90m'help' — buyruqlar ro'yxati · Tab — avtomatik to'ldirish · ↑/↓ — tarix · 'task new' — yangi topshiriq\x1b[0m\r\n\r\n";

const PASSWD_LABELS: Record<string, string> = {
  current_password: 'Joriy parol: ',
  new_password: 'Yangi parol: ',
  new_password_confirm: 'Yangi parolni qayta kiriting: ',
};

const red = (t: string) => `\x1b[31m${t}\x1b[0m`;
const green = (t: string) => `\x1b[32m${t}\x1b[0m`;

function renderOutput(res: TerminalResponse): string {
  if (!res.chunks?.length) return res.output ?? '';
  return res.chunks
    .map((c: OutputChunk) => (c.stream === 'err' ? red(c.text) : c.stream === 'hint' ? `\x1b[33m${c.text}\x1b[0m` : c.text))
    .join('');
}

type Toast = { text: string; severity: 'success' | 'error' | 'info' } | null;

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const username = user?.username ?? 'user';
  const promptKey = `termina_prompt_${username}`;

  const termRef = useRef<XTerminalHandle>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<TerminalSettings>(DEFAULT_SETTINGS);
  const [currentPath, setCurrentPath] = useState('~');
  const [structure, setStructure] = useState<string[]>([]);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [progress, setProgress] = useState<TaskProgress | null>(null);
  const [taskLoading, setTaskLoading] = useState(false);

  const [nanoFile, setNanoFile] = useState<NanoEvent | null>(null);
  const nanoClosed = useRef<(() => void) | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const deleteClosed = useRef<((deleted: boolean) => void) | null>(null);
  const [taskResult, setTaskResult] = useState<TaskResultEvent | null>(null);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [names, setNames] = useState({ first_name: '', last_name: '' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  // ==========================================
  // Ma'lumotlarni yuklash
  // ==========================================
  const fetchProfile = useCallback(async () => {
    try {
      const res = await api.get<Profile[]>('/api/profile/');
      const p = res.data?.[0];
      if (p) {
        setProfile(p);
        if (p.settings) setSettings((s) => ({ ...s, ...p.settings }));
      }
    } catch {
      /* profil yuklanmasa terminal baribir ishlaydi */
    }
  }, []);

  /** Topshiriqlar ro'yxatidan berilgan id'ni yoki eng dolzarb topshiriqni tanlaydi */
  const loadTask = useCallback(async (taskId?: number) => {
    try {
      const res = await api.get<{ tasks: Task[] }>('/task/list/');
      const tasks = res.data.tasks ?? [];
      const byId = taskId !== undefined ? tasks.find((t) => t.task_id === taskId) : undefined;
      const newest = (list: Task[]) => list.sort((a, b) => b.task_id - a.task_id)[0];
      const chosen =
        byId ??
        newest(tasks.filter((t) => t.status === 'in_progress' || t.status === 'failed')) ??
        newest(tasks.filter((t) => t.status === 'pending')) ??
        null;
      setActiveTask(chosen);
    } catch {
      /* e'tiborsiz */
    }
  }, []);

  useEffect(() => {
    fetchProfile();
    loadTask();
    api
      .get<{ lines: string[] }>('/terminal/history/', { params: { limit: 100 } })
      .then((res) => termRef.current?.setHistory(res.data.lines ?? []))
      .catch(() => {});
  }, [fetchProfile, loadTask]);

  // ==========================================
  // Javobdagi holatni qo'llash (prompt, papka, progress, sozlamalar)
  // ==========================================
  const applyState = (res: Partial<TerminalResponse>) => {
    if (res.prompt) {
      termRef.current?.setPrompt(res.prompt);
      localStorage.setItem(promptKey, res.prompt);
    }
    if (res.current_path) setCurrentPath(res.current_path);
    if (res.structure) setStructure(res.structure);
    if ('task_progress' in res) setProgress(res.task_progress ?? null);
    if (res.settings) setSettings((s) => ({ ...s, ...res.settings }));
  };

  // ==========================================
  // Hodisalar (events)
  // ==========================================
  const runPasswd = async (fields: string[]) => {
    const term = termRef.current!;
    const values: Record<string, string> = {};
    for (const field of fields) {
      const value = await term.readSecret(PASSWD_LABELS[field] ?? `${field}: `);
      if (value === null) {
        term.write('passwd: bekor qilindi\r\n');
        return;
      }
      values[field] = value;
    }
    try {
      const res = await api.post('/api/auth/password/', values);
      tokens.set(res.data.access, res.data.refresh);
      term.write(green(res.data.detail || 'passwd: parol yangilandi') + '\r\n');
    } catch (err: any) {
      const text = err?.response?.status === 429 ? "passwd: juda ko'p urinish. Bir daqiqadan so'ng qayta urining." : errorText(err, 'passwd: xatolik');
      term.write(red(text) + '\r\n');
    }
  };

  const handleEvent = async (ev: TerminalEvent) => {
    const term = termRef.current!;
    switch (ev.type) {
      case 'clear':
        term.clear();
        break;
      case 'nano':
        // Nano yopilguncha terminal kutib turadi (haqiqiy terminaldagidek)
        await new Promise<void>((resolve) => {
          nanoClosed.current = resolve;
          setNanoFile(ev);
        });
        term.focus();
        break;
      case 'password_prompt':
        await runPasswd(ev.fields);
        break;
      case 'confirm_delete_account': {
        const deleted = await new Promise<boolean>((resolve) => {
          deleteClosed.current = resolve;
          setDeleteOpen(true);
        });
        if (!deleted) term.write('Hisobni o\'chirish bekor qilindi.\r\n');
        term.focus();
        break;
      }
      case 'task_started':
        loadTask(ev.task_id);
        break;
      case 'task_result':
        setTaskResult(ev);
        setActiveTask((t) => (t && t.task_id === ev.task_id ? { ...t, status: ev.ok ? 'completed' : 'failed' } : t));
        if (ev.ok) setProgress(null);
        fetchProfile();
        break;
      case 'history_cleared':
        term.clearHistory();
        break;
    }
  };

  // ==========================================
  // Terminal callback'lari
  // ==========================================
  const runCommand = async (line: string) => {
    const term = termRef.current!;
    let data: TerminalResponse;
    try {
      const res = await api.post<TerminalResponse>('/terminal/', { command: line, color: true });
      data = res.data;
    } catch (err: any) {
      const status = err?.response?.status;
      const text = status === 429 ? "Juda ko'p so'rov. Biroz kutib qayta urining." : errorText(err, 'Server bilan aloqa yo\'q.');
      term.write(red(text) + '\r\n');
      return;
    }
    applyState(data);
    const out = renderOutput(data);
    if (out) term.write(out);
    for (const ev of data.events ?? []) await handleEvent(ev);
  };

  const complete = async (line: string): Promise<string[]> => {
    const res = await api.get<{ matches: string[] }>('/terminal/complete/', { params: { line } });
    return res.data.matches ?? [];
  };

  // ==========================================
  // Nano
  // ==========================================
  const saveNano = async (content: string): Promise<NanoSaveResult> => {
    if (!nanoFile) return { ok: false, message: 'Fayl ochilmagan' };
    try {
      const res = await api.post<NanoSaveResponse>('/terminal/nano/', { path: nanoFile.path, content });
      applyState(res.data);
      return { ok: true, message: res.data.message || '[ Saqlandi ]' };
    } catch (err) {
      return { ok: false, message: errorText(err, '[ Saqlashda xatolik ]') };
    }
  };

  const closeNano = () => {
    setNanoFile(null);
    nanoClosed.current?.();
    nanoClosed.current = null;
  };

  // ==========================================
  // Profil, sozlamalar, hisob
  // ==========================================
  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  const finishDelete = (deleted: boolean) => {
    setDeleteOpen(false);
    deleteClosed.current?.(deleted);
    deleteClosed.current = null;
  };

  const confirmDelete = async (uname: string, password: string) => {
    try {
      await api.delete('/api/profile1/', { data: { username: uname, password } });
      finishDelete(true);
      handleLogout();
      return null;
    } catch (err) {
      return errorText(err, "Hisobni o'chirib bo'lmadi.");
    }
  };

  const openProfileDialog = async () => {
    try {
      const res = await api.get('/api/profile1/');
      setNames({ first_name: res.data.first_name ?? '', last_name: res.data.last_name ?? '' });
    } catch {
      const [first = '', ...rest] = (profile?.full_name ?? '').split(' ');
      setNames({ first_name: first, last_name: rest.join(' ') });
    }
    setProfileOpen(true);
  };

  const saveProfile = async (data: { first_name: string; last_name: string }) => {
    try {
      await api.patch('/api/profile1/', data);
      setToast({ text: 'Profil yangilandi', severity: 'success' });
      fetchProfile();
      return null;
    } catch (err) {
      return errorText(err, "Profilni yangilab bo'lmadi.");
    }
  };

  const saveSettings = async (data: Partial<TerminalSettings>) => {
    try {
      const res = await api.patch<TerminalSettings>('/api/settings/', data);
      setSettings((s) => ({ ...s, ...(res.data ?? data) }));
      setToast({ text: 'Sozlamalar saqlandi', severity: 'success' });
      return null;
    } catch (err) {
      return errorText(err, "Sozlamalarni saqlab bo'lmadi.");
    }
  };

  const handleGetTask = async () => {
    setTaskLoading(true);
    try {
      const res = await api.get<Task>('/task/');
      setActiveTask(res.data);
      setToast({ text: `Yangi topshiriq: task start ${res.data.task_id}`, severity: 'info' });
    } catch (err) {
      setToast({ text: errorText(err, "Topshiriqni yuklab bo'lmadi."), severity: 'error' });
    } finally {
      setTaskLoading(false);
    }
  };

  // ==========================================
  // Ko'rinish
  // ==========================================
  return (
    <Box
      sx={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#0A0A0A',
        overflow: 'hidden',
        mr: assistantOpen ? '380px' : 0,
        transition: 'margin .2s',
      }}
    >
      <UserProfileHeader
        username={user?.username}
        profile={profile}
        assistantOpen={assistantOpen}
        onToggleAssistant={() => setAssistantOpen((o) => !o)}
        onEditProfile={openProfileDialog}
        onOpenSettings={() => setSettingsOpen(true)}
        onDeleteAccount={() => setDeleteOpen(true)}
        onLogout={handleLogout}
      />

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gridTemplateRows: 'minmax(0, 38%) minmax(0, 1fr)',
          gap: 2,
          p: 2,
        }}
      >
        <TaskPanel activeTask={activeTask} progress={progress} loading={taskLoading} onGetTask={handleGetTask} />

        <Card sx={{ bgcolor: '#121212', border: '1px solid rgba(57, 255, 20, 0.15)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <Box sx={{ bgcolor: '#1A1A1A', px: 2, py: 1, borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', gap: 1 }}>
            <Folder size={14} style={{ color: '#FFD700' }} />
            <Typography variant="subtitle2" sx={{ color: '#FFD700', fontWeight: 600, fontSize: '0.85rem' }}>
              Fayllar
            </Typography>
            <Typography variant="caption" sx={{ color: '#888', fontFamily: 'monospace', ml: 'auto' }}>
              {currentPath}
            </Typography>
          </Box>
          <CardContent sx={{ flex: 1, overflowY: 'auto', p: 2, bgcolor: '#0F0F0F' }}>
            <FileListVisualizer structure={structure} />
          </CardContent>
        </Card>

        <Card
          sx={{
            gridColumn: '1 / -1',
            bgcolor: '#000',
            border: '1px solid rgba(57, 255, 20, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <Box sx={{ bgcolor: '#1A1A1A', px: 2, py: 0.8, borderBottom: '1px solid rgba(57, 255, 20, 0.15)', display: 'flex', alignItems: 'center', gap: 1 }}>
            <TerminalIcon size={14} style={{ color: '#39FF14' }} />
            <Typography variant="caption" sx={{ color: '#B0B0B0', fontFamily: 'monospace' }}>
              {nanoFile ? `nano — ${nanoFile.display}` : `${username}@termina: ${currentPath}`}
            </Typography>
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }} onClick={() => !nanoFile && termRef.current?.focus()}>
            <XTerminal
              ref={termRef}
              initialPrompt={localStorage.getItem(promptKey) || `${username}@termina:~$ `}
              settings={settings}
              banner={BANNER}
              onCommand={runCommand}
              onComplete={complete}
            />
            {nanoFile && (
              <NanoEditor file={nanoFile} theme={settings.theme} fontSize={settings.font_size} onSave={saveNano} onClose={closeNano} />
            )}
          </Box>
        </Card>
      </Box>

      <AssistantPanel open={assistantOpen} onClose={() => setAssistantOpen(false)} />

      <TaskResultDialog
        result={taskResult}
        onClose={() => {
          setTaskResult(null);
          termRef.current?.focus();
        }}
      />
      <DeleteAccountDialog open={deleteOpen} onCancel={() => finishDelete(false)} onConfirm={confirmDelete} />
      <ProfileDialog
        open={profileOpen}
        firstName={names.first_name}
        lastName={names.last_name}
        onClose={() => setProfileOpen(false)}
        onSave={saveProfile}
      />
      <SettingsDialog open={settingsOpen} settings={settings} onClose={() => setSettingsOpen(false)} onSave={saveSettings} />

      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
        {toast ? (
          <Alert severity={toast.severity} variant="outlined" sx={{ bgcolor: '#121212' }}>
            {toast.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}
