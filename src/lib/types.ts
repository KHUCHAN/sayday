export type Page = "today" | "practice" | "sounds" | "progress" | "settings";
export interface PhoneScore {
  phoneme: string;
  accuracy: number | null;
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
  provider: "azure";
  transcript: string;
  accuracy: number;
  fluency: number;
  completeness: number;
  pronunciation: number;
  words: WordScore[];
}
export interface PracticeSession {
  id: string;
  lessonId: string;
  text: string;
  createdAt: string;
  duration: number;
  mode: "self" | "azure";
  assessment?: Assessment;
  reflection: string;
}
export interface Settings {
  dailyGoal: number;
  showKorean: boolean;
  rate: number;
  cloudConsent: boolean;
  endpoint: string;
  hasKey: boolean;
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
  saveSettings: (
    input: Partial<Settings> & { apiKey?: string },
  ) => Promise<Settings>;
  saveSession: (input: PracticeSession) => Promise<PracticeSession[]>;
  deleteSessions: () => Promise<void>;
  exportSessions: () => Promise<boolean>;
  speak: (text: string, rate: number) => Promise<void>;
  stopSpeaking: () => Promise<void>;
  assess: (input: AssessInput) => Promise<Assessment>;
  microphoneStatus: () => Promise<string>;
  openMicrophoneSettings: () => Promise<void>;
}
declare global {
  interface Window {
    sayday?: DesktopApi;
  }
}
