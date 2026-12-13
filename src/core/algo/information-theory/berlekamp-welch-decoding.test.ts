/**
 * berlekamp-welch-decoding.test.ts - Brute-force nearest-codeword oracle,
 * error correction, clean-word recovery, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./berlekamp-welch-decoding";

const FIELD = 7;
const XS = [0, 1, 2, 3, 4, 5, 6];

interface Input {
    message: number[];
    errors: Array<{ position: number; delta: number }>;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

const mod7 = (value: number): number => ((value % FIELD) + FIELD) % FIELD;

function encode(message: number[], x: number): number {
    let value = 0;
    for (let power = message.length - 1; power >= 0; power -= 1) {
        value = mod7(value * x + (message[power] ?? 0));
    }
    return value;
}

/** Brute force: the closest codeword over every message of the same length. */
function oracle(received: number[], k: number): { message: number[]; distance: number } {
    let best: number[] = new Array<number>(k).fill(0);
    let bestDistance = Infinity;
    const total = FIELD ** k;
    for (let code = 0; code < total; code += 1) {
        const message: number[] = [];
        let rest = code;
        for (let index = 0; index < k; index += 1) {
            message.push(rest % FIELD);
            rest = Math.floor(rest / FIELD);
        }
        const word = XS.map((x) => encode(message, x));
        const distance = word.reduce((sum, symbol, index) => sum + (symbol === received[index] ? 0 : 1), 0);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = message;
        }
    }
    return { message: best, distance: bestDistance };
}

function receivedFor(input: Input): number[] {
    const word = XS.map((x) => encode(input.message, x));
    for (const error of input.errors) word[error.position] = mod7((word[error.position] as number) + error.delta);
    return word;
}

describe("Berlekamp-Welch Decoding", () => {
    const input = mod.defaultInput as Input;

    it("recovers the nearest message under the brute-force oracle", () => {
        const received = receivedFor(input);
        const expected = oracle(received, input.message.length);
        expect(expected.distance).toBeLessThanOrEqual(2);
        const last = collect().at(-1)!;
        expect(last.meta["recovered"]).toEqual(expected.message);
        expect(last.meta["recovered"]).toEqual(input.message);
    });

    it("restores the original codeword and reports the corrupted positions", () => {
        const last = collect().at(-1)!;
        const corrected = last.meta["corrected"] as number[];
        const codeword = last.meta["codeword"] as number[];
        expect(corrected).toEqual(codeword);
        const received = last.meta["received"] as number[];
        const wrong = received.map((symbol, index) => (symbol === codeword[index] ? -1 : index)).filter((index) => index >= 0);
        expect(wrong).toEqual(input.errors.map((error) => error.position).sort((a, b) => a - b));
    });

    it("recovers a clean word unchanged", () => {
        const clean = { message: input.message, errors: [] };
        const last = collect(clean).at(-1)!;
        expect(last.meta["recovered"]).toEqual(input.message);
        expect(last.meta["received"]).toEqual(last.meta["codeword"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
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
