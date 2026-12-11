import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Slider,
  TextField,
  Typography,
  Alert,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import confetti from 'canvas-confetti';
import type { PromptColor, TaskResultEvent, TerminalSettings } from '../types';

const paperSx = { bgcolor: '#121212', border: '1px solid rgba(57, 255, 20, 0.25)', minWidth: 380 };

// ==========================================
// Topshiriq natijasi (task_result)
// ==========================================
export const TaskResultDialog: React.FC<{ result: TaskResultEvent | null; onClose: () => void }> = ({ result, onClose }) => {
  useEffect(() => {
    if (result?.ok) {
      confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 }, colors: ['#39FF14', '#00FF66', '#FFD700'] });
    }
  }, [result]);

  if (!result) return null;
  const { ok } = result;

  return (
    <Dialog open onClose={onClose} PaperProps={{ sx: { ...paperSx, borderColor: ok ? '#39FF14' : '#FF4444' } }}>
      <DialogTitle sx={{ color: ok ? '#39FF14' : '#FF4444', fontFamily: 'monospace' }}>
        {ok ? '✅ Topshiriq bajarildi!' : '❌ Hali tugallanmagan'}
      </DialogTitle>
      <DialogContent>
        <Typography sx={{ color: '#B0B0B0', mb: 1.5 }}>
          Bajarilgan shartlar: <b style={{ color: '#FFF' }}>{result.done} / {result.total}</b>
        </Typography>

        {ok ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <Typography
              sx={{
                color: '#39FF14',
                fontSize: '1.8rem',
                fontWeight: 700,
                fontFamily: 'monospace',
                animation: 'xpPop .6s ease-out',
                '@keyframes xpPop': { '0%': { transform: 'scale(.4)', opacity: 0 }, '70%': { transform: 'scale(1.15)' }, '100%': { transform: 'scale(1)', opacity: 1 } },
              }}
            >
              +{result.xp_gained} XP
            </Typography>
            <Typography sx={{ color: '#B0B0B0' }}>
              Jami: {result.xp} XP · Daraja {result.level} · Streak {result.streak} 🔥
            </Typography>
            {result.level_up && (
              <Alert severity="success" sx={{ mt: 1 }}>
                🎉 Tabriklaymiz! Siz {result.level}-darajaga ko'tarildingiz!
              </Alert>
            )}
          </Box>
        ) : (
          result.missing?.length > 0 && (
            <Box>
              <Typography sx={{ color: '#FF8C00', fontSize: '0.85rem', mb: 0.5 }}>Yetishmayotganlar:</Typography>
              <Box component="ul" sx={{ m: 0, pl: 2.5, color: '#E0E0E0', fontFamily: 'monospace', fontSize: '0.85rem' }}>
                {result.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </Box>
            </Box>
          )
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} variant="contained" autoFocus>
          {ok ? 'Davom etish' : 'Tushunarli'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ==========================================
// Hisobni o'chirish (confirm_delete_account)
// ==========================================
export const DeleteAccountDialog: React.FC<{
  open: boolean;
  onCancel: () => void;
  onConfirm: (username: string, password: string) => Promise<string | null>;
}> = ({ open, onCancel, onConfirm }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setUsername('');
      setPassword('');
      setError('');
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const err = await onConfirm(username.trim(), password);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <Dialog open={open} onClose={onCancel} PaperProps={{ component: 'form', onSubmit: submit, sx: { ...paperSx, borderColor: '#FF4444' } } as any}>
      <DialogTitle sx={{ color: '#FF4444' }}>Hisobni butunlay o'chirish</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="body2" sx={{ color: '#B0B0B0' }}>
          Barcha fayllar, topshiriqlar va XP o'chib ketadi. Bu amalni ortga qaytarib bo'lmaydi. Tasdiqlash uchun username va
          parolni kiriting.
        </Typography>
        <TextField label="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" />
        <TextField label="Parol" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        {error && <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Bekor qilish</Button>
        <Button type="submit" color="error" variant="contained" disabled={busy || !username || !password}>
          O'chirish
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ==========================================
// Profil (faqat ism va familiya o'zgaradi)
// ==========================================
export const ProfileDialog: React.FC<{
  open: boolean;
  firstName: string;
  lastName: string;
  onClose: () => void;
  onSave: (data: { first_name: string; last_name: string }) => Promise<string | null>;
}> = ({ open, firstName, lastName, onClose, onSave }) => {
  const [first, setFirst] = useState(firstName);
  const [last, setLast] = useState(lastName);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setFirst(firstName);
      setLast(lastName);
      setError('');
    }
  }, [open, firstName, lastName]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = await onSave({ first_name: first.trim(), last_name: last.trim() });
    if (err) setError(err);
    else onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} PaperProps={{ component: 'form', onSubmit: submit, sx: paperSx } as any}>
      <DialogTitle sx={{ color: '#39FF14' }}>Profilni tahrirlash</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
        <TextField label="Ism" value={first} onChange={(e) => setFirst(e.target.value)} autoFocus />
        <TextField label="Familiya" value={last} onChange={(e) => setLast(e.target.value)} />
        <Typography variant="caption" sx={{ color: '#777' }}>
          Parolni o'zgartirish uchun terminalga <b>passwd</b> yozing.
        </Typography>
        {error && <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Bekor qilish</Button>
        <Button type="submit" variant="contained">
          Saqlash
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ==========================================
// Terminal sozlamalari (GET/PATCH /api/settings/)
// ==========================================
const PROMPT_COLORS: PromptColor[] = ['green', 'blue', 'yellow', 'cyan', 'magenta', 'white', 'red'];

export const SettingsDialog: React.FC<{
  open: boolean;
  settings: TerminalSettings;
  onClose: () => void;
  onSave: (data: Partial<TerminalSettings>) => Promise<string | null>;
}> = ({ open, settings, onClose, onSave }) => {
  const [draft, setDraft] = useState(settings);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setError('');
    }
  }, [open, settings]);

  const set = <K extends keyof TerminalSettings>(key: K, value: TerminalSettings[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = async () => {
    const changed = Object.fromEntries(
      Object.entries(draft).filter(([k, v]) => settings[k as keyof TerminalSettings] !== v)
    ) as Partial<TerminalSettings>;
    if (Object.keys(changed).length === 0) return onClose();
    const err = await onSave(changed);
    if (err) setError(err);
    else onClose();
  };

  const group = (label: string, node: React.ReactNode) => (
    <Box>
      <Typography variant="caption" sx={{ color: '#888', display: 'block', mb: 0.5 }}>
        {label}
      </Typography>
      {node}
    </Box>
  );

  return (
    <Dialog open={open} onClose={onClose} PaperProps={{ sx: paperSx }}>
      <DialogTitle sx={{ color: '#39FF14' }}>Terminal sozlamalari</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {group(
          'Mavzu',
          <ToggleButtonGroup exclusive size="small" value={draft.theme} onChange={(_, v) => v && set('theme', v)}>
            <ToggleButton value="dark">Qorong'i</ToggleButton>
            <ToggleButton value="light">Yorug'</ToggleButton>
          </ToggleButtonGroup>
        )}
        {group(
          `Shrift o'lchami: ${draft.font_size}px`,
          <Slider min={10} max={24} step={1} value={draft.font_size} onChange={(_, v) => set('font_size', v as number)} />
        )}
        {group(
          'Prompt rangi',
          <TextField select size="small" fullWidth value={draft.prompt_color} onChange={(e) => set('prompt_color', e.target.value as PromptColor)}>
            {PROMPT_COLORS.map((c) => (
              <MenuItem key={c} value={c}>
                {c}
              </MenuItem>
            ))}
          </TextField>
        )}
        {group(
          "O'zbekcha maslahatlar",
          <ToggleButtonGroup exclusive size="small" value={draft.hints} onChange={(_, v) => v && set('hints', v)}>
            <ToggleButton value="on">Yoqilgan</ToggleButton>
            <ToggleButton value="off">O'chirilgan</ToggleButton>
          </ToggleButtonGroup>
        )}
        {group(
          'Til',
          <ToggleButtonGroup exclusive size="small" value={draft.lang} onChange={(_, v) => v && set('lang', v)}>
            <ToggleButton value="uz">O'zbek</ToggleButton>
            <ToggleButton value="en">English</ToggleButton>
            <ToggleButton value="ru">Русский</ToggleButton>
          </ToggleButtonGroup>
        )}
        <Typography variant="caption" sx={{ color: '#666' }}>
          Terminalda ham o'zgartirish mumkin: <b>termina config set theme light</b>
        </Typography>
        {error && <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Bekor qilish</Button>
        <Button onClick={submit} variant="contained">
          Saqlash
        </Button>
      </DialogActions>
    </Dialog>
  );
};
