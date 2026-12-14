/** exception-unwinding.test.ts - Independent unwinder oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./exception-unwinding";
import type { VisualFrame } from "@/types";

interface FrameSpec {
    name: string;
    handlers: Array<{ type: string }>;
    cleanup?: string;
}

interface Input {
    frames: FrameSpec[];
    throwType: string;
    throwAt: number;
}

interface Unwind {
    caught: boolean;
    landingPad: string;
    destroyed: string[];
    cleanups: string[];
}

/** Independent unwinder: linear scan, then slice for cleanup. */
function reference({ frames, throwType, throwAt }: Input): Unwind {
    let landing = -1;
    for (let i = throwAt; i < frames.length; i += 1) {
        if ((frames[i] as FrameSpec).handlers.some((handler) => handler.type === throwType)) {
            landing = i;
            break;
        }
    }
    const stop = landing < 0 ? frames.length : landing;
    const skipped = frames.slice(throwAt, stop);
    return {
        caught: landing >= 0,
        landingPad: landing >= 0 ? (frames[landing] as FrameSpec).name : "",
        destroyed: skipped.map((frame) => frame.name),
        cleanups: skipped
            .filter((frame) => frame.cleanup !== undefined)
            .map((frame) => frame.cleanup as string),
    };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalUnwind(input: Input): Unwind {
    const final = drain(input).at(-1)!;
    return {
        caught: final.meta["caught"] as boolean,
        landingPad: final.meta["landingPad"] as string,
        destroyed: final.meta["destroyed"] as string[],
        cleanups: final.meta["cleanups"] as string[],
    };
}

function checkFrames(input: Input): void {
    const frames = drain(input);
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        const ids = frame.entities.map((e) => e.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(frame.entities.filter((e) => e.metadata["row"] === 0)).toHaveLength(
            input.frames.length,
        );
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
    });
}

describe("Exception Unwinding", () => {
    it("matches the independent unwinder on the default input", () => {
        const input = mod.defaultInput as Input;
        checkFrames(input);
        expect(finalUnwind(input)).toEqual(reference(input));
    });

    it("matches for uncaught exceptions and other throw points", () => {
        const base = mod.defaultInput as Input;
        const cases: Input[] = [
            { ...base, throwType: "ValueError" },
            { ...base, throwAt: 2 },
            { ...base, throwAt: 1, throwType: "IOError" },
            { ...base, throwAt: 3 },
            { ...base, throwAt: 0, throwType: "ParseError" },
        ];
        for (const input of cases) {
            expect(finalUnwind(input), `${input.throwType}@${input.throwAt}`).toEqual(
                reference(input),
            );
        }
    });

    it("chooses the innermost matching handler", () => {
        const frames: FrameSpec[] = [
            { name: "inner", handlers: [{ type: "E" }] },
            { name: "middle", handlers: [{ type: "E" }] },
            { name: "outer", handlers: [{ type: "E" }] },
        ];
        const result = finalUnwind({ frames, throwType: "E", throwAt: 0 });
        expect(result.landingPad).toBe("inner");
        expect(result.destroyed).toEqual([]);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line), `line ${line}`).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
