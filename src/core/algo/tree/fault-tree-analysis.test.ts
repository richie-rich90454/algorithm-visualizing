/**
 * fault-tree-analysis.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./fault-tree-analysis";
import type { VisualFrame } from "@/types";

interface Gate {
    id: string;
    type: "AND" | "OR";
    inputs: string[];
}

/** Brute force: evaluate the tree for every subset of basic events, then keep minimal sets. */
function bruteCutSets(gates: Gate[], basic: string[], top: string): string[][] {
    const gateMap = new Map(gates.map((gate) => [gate.id, gate]));
    const bit = new Map(basic.map((event, index) => [event, index]));
    const evaluate = (id: string, mask: number): boolean => {
        const gate = gateMap.get(id);
        if (!gate) {
            return ((mask >> (bit.get(id) ?? 0)) & 1) === 1;
        }
        if (gate.type === "AND") {
            return gate.inputs.every((child) => evaluate(child, mask));
        }
        return gate.inputs.some((child) => evaluate(child, mask));
    };
    const trueSets: string[][] = [];
    for (let mask = 0; mask < 1 << basic.length; mask += 1) {
        if (evaluate(top, mask)) {
            trueSets.push(basic.filter((_, index) => ((mask >> index) & 1) === 1));
        }
    }
    const minimal = trueSets.filter(
        (set) => !trueSets.some((other) => other.length < set.length && other.every((x) => set.includes(x))),
    );
    return minimal
        .map((set) => [...set].sort())
        .sort((a, b) => a.length - b.length || a.join(",").localeCompare(b.join(",")));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Fault Tree Analysis", () => {
    it("finds the minimal cut sets of the default tree", () => {
        const input = mod.defaultInput as { gates: Gate[]; basic: string[]; top: string };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        const expected = bruteCutSets(input.gates, input.basic, input.top);
        expect(expected).toEqual([["B"], ["C"]]);
        expect(finalMeta?.["cutSets"]).toEqual(expected);
        expect(finalMeta?.["singlePoints"]).toEqual(["B", "C"]);
    });

    it("matches brute force on generated fault trees", () => {
        let seed = 23;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        // The low bits of this LCG are degenerate, so draw from the high bits.
        const pick = (bound: number): number => Math.floor((rand() / 0x80000000) * bound);
        for (let t = 0; t < 40; t += 1) {
            const basicCount = 2 + pick(3);
            const gateCount = 1 + pick(4);
            const basic = Array.from({ length: basicCount }, (_, i) => `e${i}`);
            const gates: Gate[] = [];
            for (let g = 0; g < gateCount; g += 1) {
                const pool = [...basic, ...gates.map((gate) => gate.id)];
                const arity = 1 + pick(Math.min(3, pool.length));
                const inputs: string[] = [];
                while (inputs.length < arity) {
                    const candidate = pool[pick(pool.length)] as string;
                    if (!inputs.includes(candidate)) {
                        inputs.push(candidate);
                    }
                }
                gates.push({ id: `g${g}`, type: pick(2) === 0 ? "AND" : "OR", inputs });
            }
            const top = (gates[gates.length - 1] as Gate).id;
            const frames = [...mod.run({ gates, basic, top })];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            expect(finalMeta?.["cutSets"]).toEqual(bruteCutSets(gates, basic, top));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
