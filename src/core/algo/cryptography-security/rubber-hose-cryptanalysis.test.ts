/** rubber-hose-cryptanalysis.test.ts - Cost oracle, pressure bound, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./rubber-hose-cryptanalysis";
import type { VisualFrame } from "@/types";

interface Input {
    keyBits: number;
    holderResistance: number;
    wrenchCost: number;
    key: string;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent cost model: pick the cheaper attack, then count the pressure. */
function oracle(input: Input): {
    chosen: string;
    brute: number;
    hose: number;
    pressure: number;
    key: string;
} {
    const bits = Math.max(1, Math.min(512, Math.floor(input.keyBits)));
    const resistance = Math.max(1, Math.min(8, Math.floor(input.holderResistance)));
    const wrench = Math.max(1, Math.min(1000, input.wrenchCost));
    const brute = 2 ** bits;
    const hose = wrench * resistance;
    const chosen = hose < brute ? "hose" : "brute";
    return {
        chosen,
        brute,
        hose,
        pressure: chosen === "hose" ? resistance : 0,
        key: chosen === "hose" ? input.key : "",
    };
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("RubberHoseCryptanalysis", () => {
    it("matches an independent cost model", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { keyBits: 4, holderResistance: 10, wrenchCost: 5, key: "0xAB" },
            { keyBits: 8, holderResistance: 1, wrenchCost: 1, key: "0x01" },
            { keyBits: 0, holderResistance: 0, wrenchCost: -3, key: "0x00" },
            { keyBits: 300, holderResistance: 8, wrenchCost: 1000, key: "0xFF" },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = oracle(input);
            expect(last.meta["chosen"]).toBe(expected.chosen);
            expect(Number(last.meta["bruteForceCost"])).toBe(expected.brute);
            expect(Number(last.meta["coercionCost"])).toBe(expected.hose);
            expect(Number(last.meta["pressure"])).toBe(expected.pressure);
            expect(last.meta["key"]).toBe(expected.key);
        }
    });

    it("applies pressure one unit at a time and never past the resistance", () => {
        const frames = collect(mod.defaultInput);
        const pressures = frames
            .map((frame) => Number(frame.meta["pressure"]))
            .filter((pressure, index, all) => index === 0 || pressure !== all[index - 1]);
        for (let i = 1; i < pressures.length; i += 1) {
            expect(pressures[i]! - pressures[i - 1]!).toBe(1);
        }
        const resistance = Number(frames[0]?.meta["resistance"]);
        expect(Math.max(...pressures)).toBe(resistance);
    });

    it("references every pseudocode line on the default input", () => {
        const frames = collect(mod.defaultInput);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
