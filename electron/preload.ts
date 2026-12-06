import { contextBridge, ipcRenderer } from "electron";
import type { DesktopApi } from "../src/lib/types";
const activeVoices = new Set<string>();
const api: DesktopApi = {
  load: () => ipcRenderer.invoke("state:load"),
  saveSettings: (input) => ipcRenderer.invoke("settings:save", input),
  saveSession: (input) => ipcRenderer.invoke("session:save", input),
  deleteSessions: () => ipcRenderer.invoke("sessions:delete"),
  exportSessions: () => ipcRenderer.invoke("sessions:export"),
  speak: async (text, rate, voice) => {
    const token = crypto.randomUUID();
    const superseded = [...activeVoices];
    activeVoices.add(token);
    try {
      return await ipcRenderer.invoke(
        "voice:speak",
        text,
        rate,
        voice,
        token,
        superseded,
      );
    } finally {
      activeVoices.delete(token);
    }
  },
  stopSpeaking: () => ipcRenderer.invoke("voice:stop", [...activeVoices]),
  assess: (input) => ipcRenderer.invoke("voice:assess", input),
  detectAccent: (input) => ipcRenderer.invoke("voice:accent", input),
  detectL1Accent: (input) => ipcRenderer.invoke("voice:l1", input),
  microphoneStatus: () => ipcRenderer.invoke("mic:status"),
  openMicrophoneSettings: () => ipcRenderer.invoke("mic:settings"),
};
contextBridge.exposeInMainWorld("sayday", Object.freeze(api));
