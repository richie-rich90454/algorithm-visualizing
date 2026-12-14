/**
 * lzp-compression.test.ts - Independent LZP decoder, round-trip property,
 * match discovery, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lzp-compression";

const CONTEXT = 3;
const TABLE_SIZE = 256;

function hashContext(data: number[], at: number): number {
    let h = 0;
    for (let k = at - CONTEXT; k < at; k += 1) h = (h * 31 + (data[k] ?? 0)) & (TABLE_SIZE - 1);
    return h;
}

/** Independent decoder written from the token semantics, not the module helper. */
function oracleDecode(tokenStrings: string[]): number[] {
    const table = new Array<number>(TABLE_SIZE).fill(-1);
    const out: number[] = [];
    for (const label of tokenStrings) {
        const at = out.length;
        const [kind, amount, source] = label.split(":");
        let predicted = -1;
        if (at >= CONTEXT) {
            const h = hashContext(out, at);
            predicted = table[h] as number;
            table[h] = at;
        }
        if (kind === "match") {
            const length = Number(amount);
            expect(predicted).toBe(Number(source));
            for (let j = 0; j < length; j += 1) out.push(out[predicted + j] as number);
        } else {
            out.push(Number(amount));
        }
    }
    return out;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("LZP compression", () => {
    it("round-trips through an independent decoder", () => {
        const inputs = [
            "",
            "a",
            "abc",
            "abracadabra abracadabra abracadabra",
            "the quick brown fox jumps over the lazy dog",
            "aaaaaaaaaaaaaaaaaaaaaaaa",
            "abcabcabcabcabcabc",
        ];
        for (const text of inputs) {
            const last = collect({ text }).at(-1)!;
            const original = [...text].map((c) => c.charCodeAt(0) & 0xff);
            expect(oracleDecode(last.meta["tokens"] as string[])).toEqual(original);
            expect(last.meta["roundTrip"]).toBe(true);
        }
    });

    it("finds matches in repetitive input", () => {
        const tokens = collect({ text: "abcabcabcabcabcabc" }).at(-1)!.meta["tokens"] as string[];
        expect(tokens.some((token) => token.startsWith("match"))).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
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
