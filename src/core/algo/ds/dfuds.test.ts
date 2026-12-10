/**
 * dfuds.test.ts – Operation-level tests for the DFUDS tree encoding.
 *
 * The oracle is an independent recursive encoder and a stack-based decoder
 * written here, not the module's own helpers.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dfuds";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function oracleEncode(parents: number[]): string {
    const children: number[][] = parents.map(() => []);
    parents.forEach((parent, node) => {
        if (parent >= 0) {
            children[parent]?.push(node);
        }
    });
    const out: string[] = ["1"];
    const walk = (node: number): void => {
        const kids = children[node] ?? [];
        out.push(`${"1".repeat(kids.length)}0`);
        for (const kid of kids) {
            walk(kid);
        }
    };
    walk(0);
    return out.join("");
}

function oraclePreorder(parents: number[]): number[] {
    const children: number[][] = parents.map(() => []);
    parents.forEach((parent, node) => {
        if (parent >= 0) {
            children[parent]?.push(node);
        }
    });
    const order: number[] = [];
    const stack: number[] = [0];
    while (stack.length > 0) {
        const node = stack.pop() as number;
        order.push(node);
        const kids = children[node] ?? [];
        for (let i = kids.length - 1; i >= 0; i -= 1) {
            stack.push(kids[i] as number);
        }
    }
    return order;
}

/** Decode the tree shape in preorder-index space. */
function oracleDecode(bits: string): number[] {
    const degrees: number[] = [];
    let ones = 0;
    for (let i = 1; i < bits.length; i += 1) {
        if (bits[i] === "1") {
            ones += 1;
        } else {
            degrees.push(ones);
            ones = 0;
        }
    }
    const shape: number[] = [];
    const stack: Array<{ node: number; slots: number }> = [];
    const open = (parent: number): void => {
        const node = shape.length;
        shape[node] = parent;
        stack.push({ node, slots: degrees[node] ?? 0 });
    };
    open(-1);
    while (stack.length > 0) {
        const top = stack[stack.length - 1];
        if (!top || top.slots === 0) {
            stack.pop();
            continue;
        }
        top.slots -= 1;
        open(top.node);
    }
    return shape;
}

function expectedShape(parents: number[]): number[] {
    const order = oraclePreorder(parents);
    const position = new Map(order.map((node, index) => [node, index]));
    return order.map((node) => {
        const parent = parents[node] ?? -1;
        return parent < 0 ? -1 : (position.get(parent) ?? -1);
    });
}

describe("DFUDS tree encoding", () => {
    it("emits well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
        });
    });

    it("matches an independent encoder and decoder", () => {
        const parents = [-1, 0, 0, 1, 1, 2, 5];
        const frames = collect({ parents });
        const last = frames[frames.length - 1];
        const bits = String(last?.meta.bits ?? "");
        expect(bits).toBe(oracleEncode(parents));
        expect(oracleDecode(bits)).toEqual(expectedShape(parents));
        expect(last?.meta.decodedParents).toEqual(parents);
    });

    it("round-trips other tree shapes", () => {
        const cases = [
            [-1],
            [-1, 0, 0, 0],
            [-1, 0, 1, 2, 3],
            [-1, 0, 0, 1, 1, 2, 2, 3, 3],
        ];
        for (const parents of cases) {
            const frames = collect({ parents });
            const last = frames[frames.length - 1];
            const bits = String(last?.meta.bits ?? "");
            expect(bits).toBe(oracleEncode(parents));
            expect(oracleDecode(bits)).toEqual(expectedShape(parents));
        }
    });

    it("references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode ?? [];
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(500);
    });
});
