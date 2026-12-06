import { contextBridge, ipcRenderer } from "electron";
import type { DesktopApi } from "../src/lib/types";
const api: DesktopApi = {
  load: () => ipcRenderer.invoke("state:load"),
  saveSettings: (input) => ipcRenderer.invoke("settings:save", input),
  saveSession: (input) => ipcRenderer.invoke("session:save", input),
  deleteSessions: () => ipcRenderer.invoke("sessions:delete"),
  exportSessions: () => ipcRenderer.invoke("sessions:export"),
  speak: (text, rate, voice) =>
    ipcRenderer.invoke("voice:speak", text, rate, voice),
  stopSpeaking: () => ipcRenderer.invoke("voice:stop"),
  assess: (input) => ipcRenderer.invoke("voice:assess", input),
  detectAccent: (input) => ipcRenderer.invoke("voice:accent", input),
  microphoneStatus: () => ipcRenderer.invoke("mic:status"),
  openMicrophoneSettings: () => ipcRenderer.invoke("mic:settings"),
};
contextBridge.exposeInMainWorld("sayday", Object.freeze(api));
