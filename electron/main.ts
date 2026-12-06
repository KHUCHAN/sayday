import {
  app,
  BrowserWindow,
  ipcMain,
  session,
  dialog,
  systemPreferences,
  shell,
  Menu,
} from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { writeFile, mkdtemp, rm } from "node:fs/promises";
import { z } from "zod";
import { Store } from "./store";
import { LocalModel } from "./local-model";
import { sessionSchema, settingsInputSchema } from "../src/lib/schema";

if (process.env.SAYDAY_DATA_DIR)
  app.setPath("userData", process.env.SAYDAY_DATA_DIR);
app.setName("Sayday");
const devUrl =
  !app.isPackaged && process.env.SAYDAY_DEV_URL === "http://127.0.0.1:5173"
    ? process.env.SAYDAY_DEV_URL
    : undefined;
let window: BrowserWindow | null;
let speech: ChildProcess | null = null;
let speechGeneration = 0;
let voicePending = 0;
const cancelledVoices = new Set<string>();
function rememberCancelled(tokens: unknown) {
  for (const token of z.array(z.uuid()).max(512).parse(tokens))
    cancelledVoices.add(token);
  while (cancelledVoices.size > 1024)
    cancelledVoices.delete(cancelledVoices.values().next().value!);
}
let assessing = false;
const hasInstanceLock = app.requestSingleInstanceLock();
if (!hasInstanceLock) app.quit();
app.on("second-instance", () => {
  if (window) {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }
});
const store = new Store(app.getPath("userData"));
const localModel = new LocalModel(
  app.isPackaged ? process.resourcesPath : join(__dirname, ".."),
  app.isPackaged,
  join(app.getPath("userData"), "model-cache-v1.2"),
  "assessment",
);
const voiceModel = new LocalModel(
  app.isPackaged ? process.resourcesPath : join(__dirname, ".."),
  app.isPackaged,
  join(app.getPath("userData"), "model-cache-v1.2"),
  "voice",
);
function trusted(url: string) {
  return devUrl
    ? url.startsWith(`${devUrl}/`)
    : url === new URL(`file://${join(__dirname, "../dist/index.html")}`).href;
}
function handle(channel: string, callback: (...args: any[]) => unknown) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (
      !window ||
      event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame ||
      !trusted(event.senderFrame.url)
    )
      throw new Error("Untrusted request");
    try {
      return await callback(...args);
    } catch (error) {
      if (error instanceof z.ZodError)
        throw new Error("입력값을 확인해 주세요.");
      throw error;
    }
  });
}
async function createWindow() {
  window = new BrowserWindow({
    width: 1380,
    height: 920,
    minWidth: 760,
    minHeight: 620,
    title: "Sayday",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 22, y: 20 },
    backgroundColor: "#fbf9f3",
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!trusted(url)) event.preventDefault();
  });
  window.on("closed", () => {
    speechGeneration++;
    speech?.kill();
    window = null;
  });
  if (devUrl) await window.loadURL(devUrl);
  else await window.loadFile(join(__dirname, "../dist/index.html"));
}
if (hasInstanceLock)
  app
    .whenReady()
    .then(async () => {
      await store.load();
      session.defaultSession.setPermissionRequestHandler(
        (contents, permission, callback, details) =>
          callback(
            contents === window?.webContents &&
              trusted(details.requestingUrl) &&
              permission === "media" &&
              "mediaTypes" in details &&
              details.mediaTypes?.every((t) => t === "audio") === true,
          ),
      );
      session.defaultSession.setPermissionCheckHandler(
        (contents, permission, _origin, details) =>
          contents === window?.webContents &&
          permission === "media" &&
          trusted(details.requestingUrl ?? "") &&
          details.mediaType === "audio",
      );
      handle("state:load", () => store.state);
      handle("settings:save", async (input) => {
        const settings = settingsInputSchema.parse(input);
        const previous = { ...store.state.settings };
        store.state.settings = { ...previous, ...settings };
        try {
          await store.persist();
        } catch {
          store.state.settings = previous;
          throw new Error(
            "설정을 저장하지 못했어요. 디스크 공간을 확인해 주세요.",
          );
        }
        return store.state.settings;
      });
      handle("session:save", async (input) => {
        const value = sessionSchema.parse(input);
        const previous = store.state.sessions;
        store.state.sessions = [
          ...previous.filter((s) => s.id !== value.id),
          value,
        ].slice(-1000);
        try {
          await store.persist();
        } catch {
          store.state.sessions = previous;
          throw new Error("연습을 저장하지 못했어요. 다시 시도해 주세요.");
        }
        return store.state.sessions;
      });
      handle("sessions:delete", async () => {
        const old = store.state.sessions;
        store.state.sessions = [];
        try {
          await store.persist();
        } catch {
          store.state.sessions = old;
          throw new Error("기록을 삭제하지 못했어요.");
        }
      });
      handle("sessions:export", async () => {
        const result = await dialog.showSaveDialog(window!, {
          defaultPath: `sayday-practice-${new Date().toISOString().slice(0, 10)}.json`,
          filters: [{ name: "JSON", extensions: ["json"] }],
        });
        if (result.canceled || !result.filePath) return false;
        await writeFile(
          result.filePath,
          JSON.stringify(
            {
              version: 1,
              exportedAt: new Date().toISOString(),
              sessions: store.state.sessions,
            },
            null,
            2,
          ),
          { mode: 0o600 },
        );
        return true;
      });
      handle(
        "voice:speak",
        async (text, rate, requestedVoice, requestToken, superseded) => {
          const token = z.uuid().parse(requestToken);
          rememberCancelled(superseded);
          if (cancelledVoices.delete(token)) return;
          const value = z.string().min(1).max(500).parse(text);
          const speed = z.number().min(0.5).max(1.2).parse(rate);
          const voice = z
            .enum(["heart", "serena"])
            .parse(requestedVoice ?? store.state.settings.voice);
          if (voicePending >= 3)
            throw new Error(
              "목소리를 준비하고 있어요. 잠시 후 다시 눌러 주세요.",
            );
          const generation = ++speechGeneration;
          if (voicePending > 0 && !speech) voiceModel.stop();
          speech?.kill();
          if (process.platform !== "darwin")
            throw new Error(
              "이 데스크톱 버전의 예문 음성은 macOS에서 지원해요.",
            );
          voicePending++;
          let directory: string | undefined;
          try {
            const bytes = await voiceModel.generateVoice(value, speed, voice);
            if (generation !== speechGeneration) return;
            directory = await mkdtemp(
              join(app.getPath("temp"), "sayday-voice-"),
            );
            const path = join(directory, "example.wav");
            await writeFile(path, bytes, { mode: 0o600 });
            if (generation !== speechGeneration) return;
            await new Promise<void>((resolve, reject) => {
              const child = spawn("/usr/bin/afplay", [path], {
                stdio: "ignore",
              });
              speech = child;
              child.once("error", () =>
                reject(
                  new Error(
                    "예문을 재생하지 못했어요. 맥의 소리 출력을 확인해 주세요.",
                  ),
                ),
              );
              child.once("exit", (code) => {
                if (speech === child) speech = null;
                generation !== speechGeneration || code === 0 || code === null
                  ? resolve()
                  : reject(
                      new Error("예문 재생이 중단됐어요. 다시 눌러 주세요."),
                    );
              });
            });
          } catch (error) {
            if (generation === speechGeneration) throw error;
          } finally {
            voicePending--;
            if (directory)
              await rm(directory, { recursive: true, force: true });
          }
        },
      );
      handle("voice:stop", (tokens) => {
        rememberCancelled(tokens);
        speechGeneration++;
        speech?.kill();
        if (voicePending > 0) voiceModel.stop();
        speech = null;
      });
      handle("voice:assess", async (input) => {
        if (assessing)
          throw new Error("현재 평가가 끝난 후 다시 시도해 주세요.");
        const parsed = z
          .object({
            audio: z.array(z.number().int().min(0).max(255)).max(960044),
            text: z.string().trim().min(1).max(500),
          })
          .strict()
          .parse(input);
        assessing = true;
        try {
          return await localModel.assess(
            new Uint8Array(parsed.audio),
            parsed.text,
          );
        } finally {
          assessing = false;
        }
      });
      handle("voice:accent", async (input) => {
        if (assessing)
          throw new Error("현재 분석이 끝난 후 다시 시도해 주세요.");
        const parsed = z
          .object({
            audio: z.array(z.number().int().min(0).max(255)).max(960044),
          })
          .strict()
          .parse(input);
        assessing = true;
        try {
          return await localModel.detectAccent(new Uint8Array(parsed.audio));
        } finally {
          assessing = false;
        }
      });
      handle("voice:l1", async (input) => {
        if (assessing)
          throw new Error("현재 분석이 끝난 후 다시 시도해 주세요.");
        const parsed = z
          .object({
            audio: z.array(z.number().int().min(0).max(255)).max(960044),
            model: z.enum(["wav2vec2", "distilhubert"]),
          })
          .strict()
          .parse(input);
        assessing = true;
        try {
          return await localModel.detectL1Accent(
            new Uint8Array(parsed.audio),
            parsed.model,
          );
        } finally {
          assessing = false;
        }
      });
      handle("mic:status", () =>
        process.platform === "darwin"
          ? systemPreferences.getMediaAccessStatus("microphone")
          : "unknown",
      );
      handle("mic:settings", () =>
        shell.openExternal(
          "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
        ),
      );
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          {
            label: "Sayday",
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "hide" },
              { role: "quit" },
            ],
          },
          { role: "editMenu" },
          { role: "viewMenu" },
          { role: "windowMenu" },
        ]),
      );
      await createWindow();
      app.on("activate", () => {
        if (!window) void createWindow();
      });
    })
    .catch((error) => {
      dialog.showErrorBox("Sayday를 시작하지 못했어요", String(error));
      app.quit();
    });
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  speechGeneration++;
  speech?.kill();
  localModel.stop();
  voiceModel.stop();
});
