export interface User {
  id?: number;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
}

export interface LoginResponse {
  access: string;
  refresh: string;
}

export type Theme = 'dark' | 'light';
export type PromptColor = 'green' | 'blue' | 'yellow' | 'cyan' | 'magenta' | 'white' | 'red';

export interface TerminalSettings {
  theme: Theme;
  font_size: number;
  lang: 'uz' | 'en' | 'ru';
  hints: 'on' | 'off';
  prompt_color: PromptColor;
}

export const DEFAULT_SETTINGS: TerminalSettings = {
  theme: 'dark',
  font_size: 14,
  lang: 'uz',
  hints: 'on',
  prompt_color: 'green',
};

export interface Profile {
  username: string;
  email: string;
  full_name: string;
  level: number;
  xp: number;
  success_streak: number;
  failed_attempts: number;
  total_completed_tasks: number;
  settings?: Partial<TerminalSettings>;
  ai_daily_limit?: number;
}

export interface Task {
  task_id: number;
  title: string;
  description: string;
  level: number;
  xp: number;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  structure: unknown;
  formatted_structure: string;
  expected_output?: string | null;
}

export interface TaskProgress {
  task_id: number;
  done: number;
  total: number;
  ok: boolean;
}

export interface OutputChunk {
  stream: 'out' | 'err' | 'hint';
  text: string;
}

export interface NanoEvent {
  type: 'nano';
  path: string;
  display: string;
  content: string;
  exists: boolean;
  writable: boolean;
}

export interface TaskResultEvent {
  type: 'task_result';
  task_id: number;
  ok: boolean;
  done: number;
  total: number;
  missing: string[];
  xp_gained: number;
  xp: number;
  level: number;
  streak: number;
  level_up: boolean;
}

export type TerminalEvent =
  | { type: 'clear' }
  | NanoEvent
  | { type: 'password_prompt'; purpose: 'passwd'; fields: string[] }
  | { type: 'confirm_delete_account' }
  | { type: 'task_started'; task_id: number }
  | TaskResultEvent
  | { type: 'history_cleared' };

export interface TerminalResponse {
  output: string;
  chunks?: OutputChunk[];
  exit_code?: number;
  events?: TerminalEvent[];
  task_progress?: TaskProgress | null;
  cwd?: string;
  current_path?: string;
  prompt?: string;
  structure?: string[];
  settings?: Partial<TerminalSettings>;
}

export interface NanoSaveResponse {
  status: 'saved';
  path: string;
  message: string;
  task_progress?: TaskProgress | null;
  current_path?: string;
  prompt?: string;
  structure?: string[];
  settings?: Partial<TerminalSettings>;
}

export interface ChatMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
  created_at?: string;
}
