import type { AccentLabel } from "./accents";
import type { L1Label, L1ModelId } from "./l1-accents";
export interface L1AccentResult {
  provider: "local";
  model: L1ModelId;
  modelVersion: string;
  durationSeconds: number;
  runtimeMs: number;
  candidates: { label: L1Label }[];
}
export type Page =
  "today" | "practice" | "sounds" | "accent" | "progress" | "settings";
export interface AccentResult {
  provider: "local";
  modelVersion: string;
  durationSeconds: number;
  runtimeMs: number;
  candidates: { label: AccentLabel; score: number }[];
  segments: {
    startSeconds: number;
    durationSeconds: number;
    label: AccentLabel;
  }[];
  segmentCheck: "not-run" | "consistent" | "varied" | "insufficient";
}
export interface PhoneScore {
  phoneme: string;
  accuracy: number | null;
  heard?: string | null;
}
export interface WordScore {
  word: string;
  accuracy: number | null;
  error: string;
  phonemes: PhoneScore[];
  offset: number;
  duration: number;
}
export interface Assessment {
  provider: "local" | "azure";
  transcript: string;
  referenceText?: string;
  modelVersion?: string;
  runtimeMs?: number;
  warnings?: string[];
  retryRecommended?: boolean;
  accuracy: number;
  fluency: number;
  completeness: number | null;
  pronunciation: number;
  words: WordScore[];
}
export interface PracticeSession {
  id: string;
  lessonId: string;
  text: string;
  createdAt: string;
  duration: number;
  mode: "self" | "local" | "azure";
  assessment?: Assessment;
  reflection: string;
}
export interface Settings {
  uiLanguage: "ko" | "en";
  dailyGoal: number;
  showKorean: boolean;
  rate: number;
  voice: "heart" | "serena";
}
export interface AppState {
  settings: Settings;
  sessions: PracticeSession[];
  storageWarning?: string;
}
export interface AssessInput {
  audio: number[];
  text: string;
}
export interface DesktopApi {
  load: () => Promise<AppState>;
  saveSettings: (input: Partial<Settings>) => Promise<Settings>;
  saveSession: (input: PracticeSession) => Promise<PracticeSession[]>;
  deleteSessions: () => Promise<void>;
  exportSessions: () => Promise<boolean>;
  speak: (
    text: string,
    rate: number,
    voice?: "heart" | "serena",
  ) => Promise<void>;
  stopSpeaking: () => Promise<void>;
  assess: (input: AssessInput) => Promise<Assessment>;
  detectAccent: (input: { audio: number[] }) => Promise<AccentResult>;
  detectL1Accent: (input: {
    audio: number[];
    model: L1ModelId;
  }) => Promise<L1AccentResult>;
  microphoneStatus: () => Promise<string>;
  openMicrophoneSettings: () => Promise<void>;
}
declare global {
  interface Window {
    sayday?: DesktopApi;
  }
}
