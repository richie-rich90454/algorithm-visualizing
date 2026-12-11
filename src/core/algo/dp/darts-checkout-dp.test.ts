/**
 * darts-checkout-dp.test.ts - Breadth-first checkout oracle, traceback
 * validity, frame shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./darts-checkout-dp";

const DARTS: Array<{ value: number; label: string; double: boolean }> = [];
for (let n = 1; n <= 20; n += 1) {
    DARTS.push({ value: n, label: `S${n}`, double: false });
    DARTS.push({ value: 2 * n, label: `D${n}`, double: true });
    DARTS.push({ value: 3 * n, label: `T${n}`, double: false });
}
DARTS.push({ value: 25, label: "25", double: false });
DARTS.push({ value: 50, label: "D25", double: true });
DARTS.sort((a, b) => a.value - b.value || Number(a.double) - Number(b.double));

/** BFS over scores; the edge into zero must be a double. */
function bfs(target: number): number {
    const dist = new Array<number>(target + 1).fill(Number.POSITIVE_INFINITY);
    dist[target] = 0;
    const queue = [target];
    while (queue.length > 0) {
        const s = queue.shift() ?? 0;
        if (s === 0) continue;
        for (const dart of DARTS) {
            if (dart.value > s) break;
            if (dart.value === s && !dart.double) continue;
            const next = s - dart.value;
            if (dist[next] === Number.POSITIVE_INFINITY) {
                dist[next] = (dist[s] ?? 0) + 1;
                queue.push(next);
            }
        }
    }
    return dist[0] ?? Number.POSITIVE_INFINITY;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return Array.from(mod.run(input));
}

function answer(input: unknown): number {
    const all = frames(input);
    return Number(all[all.length - 1]?.meta.answer ?? Number.NaN);
}

describe("DartsCheckout", () => {
    it("matches breadth-first search on the checkout graph", () => {
        for (let target = 2; target <= 50; target += 1) {
            expect(answer({ target })).toBe(bfs(target));
        }
    });

    it("reconstructs a checkout whose darts sum to the target and end on a double", () => {
        const byLabel = new Map(DARTS.map((d) => [d.label, d]));
        for (const target of [2, 3, 40, 41, 50, 60]) {
            const all = frames({ target });
            const checkout = String(all[all.length - 1]?.meta.checkout ?? "");
            const darts = checkout.split(" ").filter(Boolean).map((label) => byLabel.get(label));
            expect(darts.every((d) => d !== undefined)).toBe(true);
            expect(darts.reduce((sum, d) => sum + (d?.value ?? 0), 0)).toBe(target);
            expect(darts[darts.length - 1]?.double).toBe(true);
            expect(darts.length).toBe(answer({ target }));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? 0);
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
