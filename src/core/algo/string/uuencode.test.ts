/**
 * uuencode.test.ts – Independent encoder and decoder, multi-line handling,
 * frame shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./uuencode";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent encoder written straight from the uuencode definition. */
function oracle(bytes: number[]): string {
    let out = "";
    for (let start = 0; start < bytes.length; start += 45) {
        const chunk = bytes.slice(start, start + 45);
        out += String.fromCharCode(chunk.length + 32);
        for (let i = 0; i < chunk.length; i += 3) {
            const b0 = chunk[i] ?? 0;
            const b1 = chunk[i + 1] ?? 0;
            const b2 = chunk[i + 2] ?? 0;
            out += String.fromCharCode(
                32 + (b0 >> 2),
                32 + (((b0 & 3) << 4) | (b1 >> 4)),
                32 + (((b1 & 15) << 2) | (b2 >> 6)),
                32 + (b2 & 63),
            );
        }
        out += "\n";
    }
    return `${out}\`\n`;
}

/** Independent decoder, used to round-trip the module's output. */
function decode(encoded: string): number[] {
    const out: number[] = [];
    for (const line of encoded.split("\n")) {
        if (line === "") continue;
        const length = line.charCodeAt(0) - 32;
        if (length <= 0) break;
        const body = line.slice(1);
        const bytes: number[] = [];
        for (let i = 0; i + 3 < body.length; i += 4) {
            const f = [0, 1, 2, 3].map((k) => (body.charCodeAt(i + k) - 32) & 63);
            bytes.push(
                ((f[0] as number) << 2) | ((f[1] as number) >> 4),
                (((f[1] as number) & 15) << 4) | ((f[2] as number) >> 2),
                (((f[2] as number) & 3) << 6) | (f[3] as number),
            );
        }
        out.push(...bytes.slice(0, length));
    }
    return out;
}

function lastFrame(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

describe("UUencode", () => {
    it("matches the independent encoder", () => {
        const text = "Hello";
        const bytes = Array.from(new TextEncoder().encode(text));
        const frames = collect({ text });
        expect(lastFrame(frames).meta["output"]).toBe(oracle(bytes));
    });

    it("round-trips through the independent decoder", () => {
        const text = "The quick brown fox jumps over the lazy dog";
        const frames = collect({ text });
        const decoded = decode(String(lastFrame(frames).meta["output"]));
        expect(decoded).toEqual(Array.from(new TextEncoder().encode(text)));
    });

    it("splits long input into several lines", () => {
        const text = "x".repeat(50);
        const frames = collect({ text });
        const output = String(lastFrame(frames).meta["output"]);
        expect(output.split("\n").filter((line) => line !== "")).toHaveLength(3);
        expect(decode(output)).toEqual(Array.from(new TextEncoder().encode(text)));
    });

    it("emits well-formed frames with every pseudocode line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
