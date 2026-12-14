/**
 * base45-encoding.test.ts - Independent Base45 decoder, round-trip property,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./base45-encoding";

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

/** Independent decoder written from the RFC 9285 description. */
function oracleDecode(text: string): number[] {
    const out: number[] = [];
    let i = 0;
    while (i + 3 <= text.length) {
        const v =
            ALPHABET.indexOf(text[i]!) +
            ALPHABET.indexOf(text[i + 1]!) * 45 +
            ALPHABET.indexOf(text[i + 2]!) * 2025;
        out.push(Math.floor(v / 256), v % 256);
        i += 3;
    }
    if (i + 2 === text.length) {
        const v = ALPHABET.indexOf(text[i]!) + ALPHABET.indexOf(text[i + 1]!) * 45;
        out.push(v);
    }
    return out;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Base45 encoding", () => {
    it("round-trips text and byte inputs through an independent decoder", () => {
        const cases: Array<{ text?: string; bytes?: number[] }> = [
            { text: "" },
            { text: "A" },
            { text: "AB" },
            { text: "Hello" },
            { text: "Base45 is a compact alphabet!" },
            { bytes: [0, 0, 0] },
            { bytes: [255, 255, 255, 255] },
            { bytes: [0, 1, 2, 3, 4, 5, 250, 251] },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames.at(-1)!;
            const encoded = String(last.meta["output"]);
            const original =
                input.bytes ?? [...(input.text ?? "")].map((c) => c.charCodeAt(0) & 0xff);
            expect(oracleDecode(encoded)).toEqual(original);
            expect(last.meta["roundTrip"]).toBe(true);
        }
    });

    it("uses three symbols for a pair and two for a lone byte", () => {
        expect(String(collect({ bytes: [0, 0] }).at(-1)!.meta["output"])).toBe("000");
        expect(String(collect({ bytes: [0] }).at(-1)!.meta["output"])).toBe("00");
        expect(String(collect({ bytes: [255, 255] }).at(-1)!.meta["output"])).toHaveLength(3);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
