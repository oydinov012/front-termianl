import React, { useState } from 'react';
import { Avatar, Box, Button, Divider, IconButton, LinearProgress, Menu, MenuItem, Paper, Tooltip, Typography } from '@mui/material';
import { Bot, ChevronDown, LogOut, Settings, SlidersHorizontal, UserX } from 'lucide-react';
import type { Profile } from '../types';

// Backend: 5 ta ketma-ket muvaffaqiyatli topshiriq → keyingi daraja
const LEVEL_UP_STREAK = 5;

interface UserProfileHeaderProps {
  username?: string;
  profile: Profile | null;
  assistantOpen: boolean;
  onToggleAssistant: () => void;
  onEditProfile: () => void;
  onOpenSettings: () => void;
  onDeleteAccount: () => void;
  onLogout: () => void;
}

export const UserProfileHeader: React.FC<UserProfileHeaderProps> = ({
  username,
  profile,
  assistantOpen,
  onToggleAssistant,
  onEditProfile,
  onOpenSettings,
  onDeleteAccount,
  onLogout,
}) => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const name = profile?.username || username || 'Foydalanuvchi';
  const streak = profile?.success_streak ?? 0;
  const streakPercent = Math.min((streak / LEVEL_UP_STREAK) * 100, 100);

  const pick = (action: () => void) => () => {
    setAnchorEl(null);
    action();
  };

  return (
    <Paper elevation={0} sx={{ bgcolor: '#121212', borderBottom: '1px solid rgba(57, 255, 20, 0.2)', px: 3, py: 1.2, zIndex: 10 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5 }}>
          <Avatar sx={{ bgcolor: '#39FF14', color: '#121212', width: 38, height: 38, fontWeight: 700 }}>{name[0].toUpperCase()}</Avatar>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography sx={{ color: '#FFF', fontWeight: 600, fontSize: '0.95rem' }}>
                {profile?.full_name || name}
              </Typography>
              <Typography
                variant="caption"
                sx={{ bgcolor: 'rgba(57, 255, 20, 0.1)', color: '#39FF14', px: 1, py: 0.2, borderRadius: 1, fontWeight: 'bold' }}
              >
                LVL {profile?.level ?? 1}
              </Typography>
              <Typography variant="caption" sx={{ color: '#FFD700', fontWeight: 'bold' }}>
                {profile?.xp ?? 0} XP
              </Typography>
            </Box>
            <Tooltip title={`Keyingi darajagacha: ${LEVEL_UP_STREAK - streak} ta ketma-ket muvaffaqiyat`}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: 240, mt: 0.5 }}>
                <LinearProgress
                  variant="determinate"
                  value={streakPercent}
                  sx={{ flex: 1, height: 4, bgcolor: '#2A2A2A', borderRadius: 2, '& .MuiLinearProgress-bar': { bgcolor: '#39FF14' } }}
                />
                <Typography variant="caption" sx={{ color: '#777', fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
                  {streak} / {LEVEL_UP_STREAK} 🔥
                </Typography>
              </Box>
            </Tooltip>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5 }}>
          <Typography variant="caption" sx={{ color: '#B0B0B0' }}>
            Bajarilgan: <b style={{ color: '#FFF' }}>{profile?.total_completed_tasks ?? 0}</b>
          </Typography>
          <Button
            size="small"
            variant={assistantOpen ? 'contained' : 'outlined'}
            startIcon={<Bot size={14} />}
            onClick={onToggleAssistant}
            sx={{ fontSize: '0.75rem' }}
          >
            AI yordamchi
          </Button>
          <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} sx={{ color: '#39FF14' }} title="Menyu">
            <ChevronDown size={18} />
          </IconButton>
        </Box>

        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={() => setAnchorEl(null)}
          PaperProps={{
            sx: {
              bgcolor: '#1A1A1A',
              border: '1px solid rgba(57, 255, 20, 0.2)',
              mt: 1,
              '& .MuiMenuItem-root': { fontSize: '0.85rem', gap: 1.5, '&:hover': { bgcolor: 'rgba(57, 255, 20, 0.1)', color: '#39FF14' } },
            },
          }}
        >
          <MenuItem onClick={pick(onEditProfile)}>
            <Settings size={16} /> Profilni tahrirlash
          </MenuItem>
          <MenuItem onClick={pick(onOpenSettings)}>
            <SlidersHorizontal size={16} /> Terminal sozlamalari
          </MenuItem>
          <Divider sx={{ borderColor: '#2A2A2A' }} />
          <MenuItem onClick={pick(onDeleteAccount)} sx={{ color: '#FF4444' }}>
            <UserX size={16} /> Hisobni o'chirish
          </MenuItem>
          <MenuItem onClick={pick(onLogout)} sx={{ color: '#FF4444' }}>
            <LogOut size={16} /> Chiqish
          </MenuItem>
        </Menu>
      </Box>
    </Paper>
  );
};

export default UserProfileHeader;
