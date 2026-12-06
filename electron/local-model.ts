import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  assessmentSchema,
  accentResultSchema,
  l1AccentResultSchema,
} from "../src/lib/schema";
import type {
  Assessment,
  AccentResult,
  L1AccentResult,
} from "../src/lib/types";
import type { L1ModelId } from "../src/lib/l1-accents";
import { validateWav } from "./assessment";

const probability = z.number().finite().min(0).max(1);
const localResult = z.object({
  modelVersion: z.string(),
  referenceText: z.string(),
  scores: z.object({
    total: probability,
    accuracy: probability,
    fluency: probability,
  }),
  completeness: probability.nullable(),
  warnings: z.array(z.string()),
  runtimeMs: z.number().finite().nonnegative(),
  audio: z
    .object({
      retry_recommended: z.boolean().optional(),
      issues: z.array(z.string()).optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
  words: z
    .array(
      z.object({
        text: z.string(),
        prob: probability,
        start: z.number().finite().nonnegative(),
        end: z.number().finite().nonnegative(),
        omitted: z.boolean(),
        phones: z.array(
          z.object({
            ipa: z.string(),
            prob: probability,
            heard: z.string().nullable().optional(),
          }),
        ),
      }),
    )
    .min(1)
    .max(500),
});
export function normalizeLocal(raw: unknown): Assessment {
  const value = localResult.parse(raw);
  return assessmentSchema.parse({
    provider: "local",
    transcript: "",
    referenceText: value.referenceText,
    pronunciation: value.scores.total * 100,
    accuracy: value.scores.accuracy * 100,
    fluency: value.scores.fluency * 100,
    completeness: value.completeness === null ? null : value.completeness * 100,
    modelVersion: value.modelVersion,
    runtimeMs: value.runtimeMs,
    warnings: value.warnings,
    retryRecommended: Boolean(value.audio?.retry_recommended),
    words: value.words.map((w) => ({
      word: w.text,
      accuracy: w.prob * 100,
      error: w.omitted ? "Omission" : w.prob < 0.6 ? "NeedsPractice" : "None",
      offset: w.start,
      duration: Math.max(0, w.end - w.start),
      phonemes: w.phones.map((p) => ({
        phoneme: p.ipa,
        accuracy: p.prob * 100,
        heard: p.heard ?? null,
      })),
    })),
  });
}

export class LocalModel {
  private child: ChildProcessWithoutNullStreams | null = null;
  private boot: Promise<void> | null = null;
  private cancelBoot: (() => void) | null = null;
  private pending = new Map<
    number,
    {
      resolve: (a: unknown) => void;
      reject: (e: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private nextId = 0;
  constructor(
    private root: string,
    private packaged: boolean,
    private cacheDirectory?: string,
    private role: "all" | "assessment" | "voice" = "all",
  ) {}
  private start(): Promise<void> {
    if (this.boot) return this.boot;
    const runtime = join(
      this.root,
      "model-runtime",
      "sayday-model",
      "sayday-model",
    );
    const python = join(this.root, ".venv-model", "bin", "python");
    const executable =
      !this.packaged && existsSync(python)
        ? python
        : existsSync(runtime)
          ? runtime
          : null;
    if (!executable)
      return Promise.reject(
        new Error(
          "로컬 모델이 포함되지 않은 빌드예요. 최신 무료 맥 설치 파일을 사용해 주세요.",
        ),
      );
    this.boot = new Promise((resolve, reject) => {
      const args =
        executable === python ? [join(this.root, "model", "worker.py")] : [];
      const child = spawn(executable, args, {
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          PYTHONUNBUFFERED: "1",
          PRONUNCIADA_CACHE: this.packaged
            ? this.cacheDirectory!
            : join(this.root, "model-cache"),
          PRONUNCIADA_NATIVENESS: "0",
          SAYDAY_WORKER_ROLE: this.role,
        },
      });
      this.child = child;
      const timeout = setTimeout(() => {
        reject(
          new Error("로컬 모델 준비 시간이 초과됐어요. 앱을 다시 열어 주세요."),
        );
        this.stop();
      }, 60_000);
      this.cancelBoot = () => {
        clearTimeout(timeout);
        reject(new Error("목소리 준비를 중단했어요."));
      };
      let ready = false;
      const fail = () => {
        if (this.child !== child) return;
        clearTimeout(timeout);
        this.cancelBoot = null;
        this.boot = null;
        this.child = null;
        if (!ready)
          reject(
            new Error(
              "로컬 발음 모델을 시작하지 못했어요. 최신 맥 빌드를 다시 설치해 주세요.",
            ),
          );
        for (const item of this.pending.values()) {
          clearTimeout(item.timer);
          item.reject(
            new Error(
              "평가가 중단됐어요. 녹음은 유지되어 있으니 다시 시도해 주세요.",
            ),
          );
        }
        this.pending.clear();
      };
      child.once("error", fail);
      child.once("exit", fail);
      child.stderr.on("data", () => {});
      createInterface({ input: child.stdout }).on("line", (line) => {
        if (this.child !== child) return;
        let value;
        try {
          value = JSON.parse(line);
        } catch {
          return;
        }
        if (value.ready) {
          ready = true;
          clearTimeout(timeout);
          this.cancelBoot = null;
          resolve();
          return;
        }
        const item = this.pending.get(value.id);
        if (!item) return;
        clearTimeout(item.timer);
        this.pending.delete(value.id);
        if (value.error) {
          item.reject(new Error(String(value.error)));
          return;
        }
        item.resolve(value.result);
      });
    });
    return this.boot;
  }
  async assess(audio: Uint8Array, text: string): Promise<Assessment> {
    validateWav(audio);
    return this.request(audio, { text }, normalizeLocal);
  }
  async detectAccent(audio: Uint8Array): Promise<AccentResult> {
    if (validateWav(audio) < 10)
      throw new Error("악센트 탐색에는 10~30초 길이의 영어 음성이 필요해요.");
    return this.request(audio, { kind: "accent" }, (raw) =>
      accentResultSchema.parse(raw),
    );
  }
  async detectL1Accent(
    audio: Uint8Array,
    model: L1ModelId,
  ): Promise<L1AccentResult> {
    if (validateWav(audio) < 10)
      throw new Error("악센트 탐색에는 10~30초 길이의 영어 음성이 필요해요.");
    return this.request(audio, { kind: "l1", model }, (raw) => {
      const result = l1AccentResultSchema.parse(raw);
      if (result.model !== model) throw new Error("L1 model mismatch");
      return result;
    });
  }
  async generateVoice(
    text: string,
    speed: number,
    voice: "heart" | "serena",
  ): Promise<Buffer> {
    return this.request(
      new Uint8Array(),
      { kind: "tts", text, speed, voice },
      (raw) => {
        const value = z
          .object({
            audio: z.string().max(7_700_000),
            sampleRate: z.literal(24000),
          })
          .parse(raw);
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value.audio))
          throw new Error("Invalid voice encoding");
        const bytes = Buffer.from(value.audio, "base64");
        if (
          bytes.length < 48 ||
          bytes.length > 5_760_044 ||
          bytes.toString("ascii", 0, 4) !== "RIFF" ||
          bytes.toString("ascii", 8, 12) !== "WAVE" ||
          bytes.readUInt16LE(20) !== 1 ||
          bytes.readUInt16LE(22) !== 1 ||
          bytes.readUInt32LE(24) !== 24000 ||
          bytes.readUInt16LE(34) !== 16 ||
          bytes.toString("ascii", 36, 40) !== "data" ||
          bytes.readUInt32LE(40) + 44 !== bytes.length
        )
          throw new Error("Invalid generated voice");
        return bytes;
      },
    );
  }
  private async request<T>(
    audio: Uint8Array,
    payload: Record<string, unknown>,
    normalize: (raw: unknown) => T,
  ): Promise<T> {
    await this.start();
    const id = ++this.nextId;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new Error(
            "평가 시간이 초과됐어요. 짧게 녹음한 뒤 다시 시도해 주세요.",
          ),
        );
        this.stop();
      }, 45_000);
      this.pending.set(id, {
        resolve: (raw) => {
          try {
            resolve(normalize(raw));
          } catch {
            reject(
              new Error("로컬 모델 응답을 읽지 못했어요. 다시 시도해 주세요."),
            );
          }
        },
        reject,
        timer,
      });
      this.child!.stdin.write(
        JSON.stringify({
          id,
          ...payload,
          audio: Buffer.from(audio).toString("base64"),
        }) + "\n",
        (error) => {
          if (error) {
            clearTimeout(timer);
            this.pending.delete(id);
            reject(new Error("로컬 모델에 음성을 전달하지 못했어요."));
          }
        },
      );
    });
  }
  stop() {
    this.cancelBoot?.();
    this.cancelBoot = null;
    const child = this.child;
    this.child = null;
    this.boot = null;
    for (const item of this.pending.values()) {
      clearTimeout(item.timer);
      item.reject(
        new Error(
          "분석이 중단됐어요. 녹음은 유지되어 있으니 다시 시도해 주세요.",
        ),
      );
    }
    this.pending.clear();
    child?.kill();
  }
}
