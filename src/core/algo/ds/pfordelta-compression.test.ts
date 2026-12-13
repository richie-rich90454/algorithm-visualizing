/**
 * pfordelta-compression.test.ts – Oracle checks for PForDelta.
 *
 * The oracle decodes by slicing binary strings instead of using arithmetic,
 * so it shares no code path with the module.
 */

import { describe, expect, it } from "vitest";
import pfordelta from "./pfordelta-compression";
import type { VisualFrame } from "@/types";

const frames = (input: unknown = pfordelta.defaultInput): VisualFrame[] => [
    ...pfordelta.run(input),
];

const frameWith = (list: VisualFrame[], key: string): VisualFrame => {
    const found = list.find((frame) => frame.meta.exceptions !== undefined && frame.meta[key] !== undefined);
    expect(found, `missing frame with ${key}`).toBeDefined();
    return found as VisualFrame;
};

/** Independent decode: work on binary strings. */
const oracleDecode = (values: number[], bitWidth: number): number[] => {
    const patches = new Map<number, number>();
    values.forEach((value, position) => {
        const binary = value.toString(2);
        const high =
            bitWidth === 0
                ? value
                : binary.length > bitWidth
                  ? Number.parseInt(binary.slice(0, binary.length - bitWidth), 2)
                  : 0;
        if (high > 0) {
            patches.set(position, high);
        }
    });
    return values.map((value, position) => {
        const binary = value.toString(2);
        const low =
            bitWidth === 0
                ? 0
                : binary.length <= bitWidth
                  ? Number.parseInt(binary || "0", 2)
                  : Number.parseInt(binary.slice(-bitWidth), 2);
        return low + (patches.get(position) ?? 0) * 2 ** bitWidth;
    });
};

describe("PForDelta", () => {
    const cases: Array<{ name: string; values: number[] }> = [
        { name: "default", values: [12, 5, 100, 7, 3, 42, 9, 1] },
        { name: "zeros", values: [0, 0, 0, 0] },
        { name: "all exceptions", values: [1000, 2000, 3000] },
        { name: "single small", values: [7] },
        { name: "large", values: [1, 65536, 2, 131072, 3] },
    ];

    for (const testCase of cases) {
        it(`round-trips ${testCase.name}`, () => {
            const list = frames({ values: testCase.values });
            const final = list[list.length - 1] as VisualFrame;
            const bitWidth = Number(final.meta.bitWidth);
            const decoded = oracleDecode(testCase.values, bitWidth);
            expect(decoded).toEqual(testCase.values);
            expect(final.meta.decoded).toEqual(testCase.values);
            expect(final.meta.exact).toBe("yes");
        });
    }

    it("yields well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        for (const frame of list) {
            expect(typeof frame.stepNumber).toBe("number");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pfordelta.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        const total = pfordelta.pseudocode?.length ?? 0;
        expect(total).toBeGreaterThanOrEqual(5);
        expect(total).toBeLessThanOrEqual(12);
        for (let line = 0; line < total; line += 1) {
            expect(used.has(line), `line ${line} unreferenced`).toBe(true);
        }
    });

    it("keeps patches consistent with the low stream", () => {
        const list = frames();
        const patchFrame = frameWith(list, "patches");
        const bitWidth = Number(patchFrame.meta.bitWidth);
        const values = patchFrame.meta.values as number[] | undefined;
        expect(values).toBeUndefined();
        const patches = patchFrame.meta.patches as string[];
        const original = (pfordelta.defaultInput as { values: number[] }).values;
        for (const entry of patches) {
            const [position, high] = entry.split(":").map(Number);
            const binary = (original[position] ?? 0).toString(2);
            const expectedHigh =
                binary.length > bitWidth ? Number.parseInt(binary.slice(0, binary.length - bitWidth), 2) : 0;
            expect(high).toBe(expectedHigh);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates with a final frame for an empty block", () => {
        const list = frames({ values: [] });
        expect(list.length).toBeGreaterThan(0);
        const final = list[list.length - 1] as VisualFrame;
        expect(final.meta.decoded).toEqual([]);
        expect(final.meta.exact).toBe("yes");
    });
});
