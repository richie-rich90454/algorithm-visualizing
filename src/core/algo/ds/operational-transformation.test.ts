/**
 * operational-transformation.test.ts - Convergence across every delivery
 * order, an independent character-multiset oracle, frame shape, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./operational-transformation";

type RawOp =
    | { type: "insert"; pos: number; text: string }
    | { type: "delete"; pos: number; count: number };

interface Input {
    initial: string;
    siteA: RawOp[];
    siteB: RawOp[];
    deliveries: Array<[string, string]>;
}

/** Every merge of the two per-site delivery queues, preserving each order. */
function interleavings(a: Array<[string, string]>, b: Array<[string, string]>): Array<Array<[string, string]>> {
    if (a.length === 0) {
        return [b];
    }
    if (b.length === 0) {
        return [a];
    }
    const out: Array<Array<[string, string]>> = [];
    for (const rest of interleavings(a.slice(1), b)) {
        out.push([a[0] as [string, string], ...rest]);
    }
    for (const rest of interleavings(a, b.slice(1))) {
        out.push([b[0] as [string, string], ...rest]);
    }
    return out;
}

function lastFrame(input: Input) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("Operational Transformation", () => {
    const input = mod.defaultInput as Input;

    it("converges to the same document for every delivery order", () => {
        const aDeliveries: Array<[string, string]> = input.deliveries.filter(([from]) => from === "A");
        const bDeliveries: Array<[string, string]> = input.deliveries.filter(([from]) => from === "B");
        const orders = interleavings(aDeliveries, bDeliveries);
        expect(orders.length).toBe(6);
        for (const deliveries of orders) {
            const last = lastFrame({ ...input, deliveries });
            expect(last.meta["docA"]).toBe(last.meta["docB"]);
        }
    });

    it("keeps exactly the surviving characters", () => {
        // "abcd", insert X,Y,Z, delete b,c and c: {a, d, X, Y, Z} remain.
        const expected = ["a", "d", "X", "Y", "Z"].sort().join("");
        const last = lastFrame(input);
        const doc = String(last.meta["docA"]);
        expect(doc.split("").sort().join("")).toBe(expected);
        expect(doc).toBe("aXYZd");
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((x, y) => x - y)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
