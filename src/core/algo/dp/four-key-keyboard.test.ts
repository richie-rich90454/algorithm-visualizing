import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./four-key-keyboard";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Exhaustive simulation of every key sequence for a small keystroke budget. */
function bruteForce(keys: number): number {
    const keysAvailable = ["A", "select", "copy", "paste"] as const;
    let best = 0;
    const walk = (left: number, screen: number, clipboard: number, selected: number): void => {
        if (left === 0) {
            best = Math.max(best, screen);
            return;
        }
        for (const key of keysAvailable) {
            if (key === "A") walk(left - 1, screen + 1, clipboard, 0);
            else if (key === "select") walk(left - 1, screen, clipboard, screen);
            else if (key === "copy") walk(left - 1, screen, selected, selected);
            else walk(left - 1, screen + clipboard, clipboard, selected);
        }
    };
    walk(keys, 0, 0, 0);
    return best;
}

describe("FourKeyKeyboard", () => {
    it("yields well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const seen = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("matches the exhaustive key simulation", () => {
        for (let keys = 4; keys <= 8; keys += 1) {
            const frames = collect({ keystrokes: keys });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(bruteForce(keys));
        }
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(5000);
    });
});
