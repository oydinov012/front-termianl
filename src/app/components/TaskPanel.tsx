import React from 'react';
import { Card, CardContent, Box, Typography, Button, LinearProgress, Chip } from '@mui/material';
import { CheckCircle, Play, RefreshCw } from 'lucide-react';
import type { Task, TaskProgress } from '../types';

interface TaskPanelProps {
  activeTask: Task | null;
  progress: TaskProgress | null;
  loading?: boolean;
  onGetTask: () => void;
}

const STATUS_LABEL: Record<Task['status'], { text: string; color: string }> = {
  pending: { text: 'Boshlanmagan', color: '#888' },
  in_progress: { text: 'Bajarilmoqda', color: '#FFD700' },
  completed: { text: 'Bajarildi', color: '#39FF14' },
  failed: { text: 'Qayta urining', color: '#FF4444' },
};

export const TaskPanel: React.FC<TaskPanelProps> = ({ activeTask, progress, loading, onGetTask }) => {
  const showProgress = progress && activeTask && progress.task_id === activeTask.task_id;
  const percent = showProgress && progress.total > 0 ? (progress.done / progress.total) * 100 : 0;
  const status = activeTask ? STATUS_LABEL[activeTask.status] : null;

  return (
    <Card
      sx={{
        bgcolor: '#121212',
        border: '1px solid rgba(57, 255, 20, 0.15)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        height: '100%',
      }}
    >
      <Box
        sx={{
          bgcolor: '#1A1A1A',
          px: 2,
          py: 1,
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <CheckCircle size={14} style={{ color: '#39FF14' }} />
          <Typography variant="subtitle2" sx={{ color: '#39FF14', fontWeight: 600, fontSize: '0.85rem' }}>
            {activeTask ? `Topshiriq #${activeTask.task_id}` : 'Joriy topshiriq'}
          </Typography>
          {status && (
            <Chip
              label={status.text}
              size="small"
              sx={{ height: 18, fontSize: '0.7rem', color: status.color, bgcolor: 'rgba(255,255,255,0.05)' }}
            />
          )}
        </Box>
        <Button
          size="small"
          variant="outlined"
          disabled={loading}
          onClick={onGetTask}
          startIcon={activeTask ? <RefreshCw size={12} /> : <Play size={12} />}
          sx={{ color: '#39FF14', borderColor: '#39FF14', fontSize: '0.75rem', py: 0.2, px: 1.5 }}
        >
          {activeTask ? 'Yangilash' : 'Topshiriq olish'}
        </Button>
      </Box>

      {showProgress && (
        <Box sx={{ px: 2, pt: 1.2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption" sx={{ color: '#888' }}>
              Bajarilgan shartlar
            </Typography>
            <Typography variant="caption" sx={{ color: progress.ok ? '#39FF14' : '#FFF', fontFamily: 'monospace' }}>
              {progress.done} / {progress.total}
              {progress.ok && ' · task check yozing'}
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={percent}
            sx={{
              height: 6,
              borderRadius: 3,
              bgcolor: '#2A2A2A',
              '& .MuiLinearProgress-bar': { bgcolor: progress.ok ? '#39FF14' : '#FFD700', transition: 'transform .4s' },
            }}
          />
        </Box>
      )}

      <CardContent sx={{ flex: 1, overflowY: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {activeTask ? (
          <>
            <Typography variant="h6" sx={{ color: '#FFF', fontSize: '1rem', fontWeight: 600 }}>
              {activeTask.title}
            </Typography>
            <Typography variant="body2" sx={{ color: '#B0B0B0', fontSize: '0.85rem', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {activeTask.description}
            </Typography>

            {activeTask.status === 'pending' && (
              <Typography variant="caption" sx={{ color: '#FFD700', fontFamily: 'monospace' }}>
                Boshlash uchun terminalga yozing: task start {activeTask.task_id}
              </Typography>
            )}

            {activeTask.formatted_structure && (
              <Box sx={{ bgcolor: '#000', p: 1.5, borderRadius: 1, border: '1px solid #2A2A2A' }}>
                <Typography variant="caption" sx={{ color: '#FF8C00', fontWeight: 'bold', display: 'block', mb: 0.5 }}>
                  Kutilayotgan natija:
                </Typography>
                <Typography
                  component="pre"
                  sx={{ m: 0, fontFamily: '"JetBrains Mono", monospace', color: '#00FF66', fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}
                >
                  {activeTask.formatted_structure}
                </Typography>
              </Box>
            )}

            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 'auto', pt: 1, borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
              <Typography variant="caption" sx={{ color: '#888' }}>
                Daraja: <b style={{ color: '#FFF' }}>{activeTask.level}</b>
              </Typography>
              <Typography variant="caption" sx={{ color: '#888' }}>
                Mukofot: <b style={{ color: '#39FF14' }}>+{activeTask.xp} XP</b>
              </Typography>
            </Box>
          </>
        ) : (
          <Box sx={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
            <Typography variant="body2" sx={{ color: '#666', textAlign: 'center' }}>
              Sizda faol topshiriq yo'q.
            </Typography>
            <Typography variant="caption" sx={{ color: '#555', textAlign: 'center' }}>
              Tugmani bosing yoki terminalga <b>task new</b> yozing.
            </Typography>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};

export default TaskPanel;
