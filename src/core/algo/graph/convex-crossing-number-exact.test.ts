import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./convex-crossing-number-exact";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface Task {
    ids: string[];
    edges: Array<[string, string]>;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: try every circular order and count alternating chord pairs. */
function oracleCrossings(task: Task): number {
    const ids = task.ids;
    const n = ids.length;
    const pairs = task.edges
        .map(([a, b]) => [ids.indexOf(a), ids.indexOf(b)] as [number, number])
        .filter(([a, b]) => a >= 0 && b >= 0 && a !== b)
        .map(([a, b]) => (a < b ? [a, b] : [b, a]) as [number, number]);
    const unique = [
        ...new Map(pairs.map(([a, b]) => [`${a}|${b}`, [a, b] as [number, number]])).values(),
    ];

    const count = (order: number[]): number => {
        const pos = new Array<number>(n).fill(-1);
        order.forEach((v, p) => {
            pos[v] = p;
        });
        let total = 0;
        for (let i = 0; i < unique.length; i += 1) {
            for (let j = i + 1; j < unique.length; j += 1) {
                const [a, b] = unique[i] as [number, number];
                const [c, d] = unique[j] as [number, number];
                if (new Set([a, b, c, d]).size < 4) continue;
                const sorted = [
                    pos[a] as number,
                    pos[b] as number,
                    pos[c] as number,
                    pos[d] as number,
                ].sort((x, y) => x - y);
                const p1 = pos[a] as number;
                const p2 = pos[b] as number;
                const p3 = pos[c] as number;
                const p4 = pos[d] as number;
                const low = sorted[0] as number;
                const second = sorted[1] as number;
                const third = sorted[2] as number;
                const high = sorted[3] as number;
                void p1;
                void p2;
                void p3;
                void p4;
                const firstPair = new Set([Math.min(p1, p2), Math.max(p1, p2)]);
                const secondPair = new Set([Math.min(p3, p4), Math.max(p3, p4)]);
                const alternate =
                    (firstPair.has(low) &&
                        firstPair.has(third) &&
                        secondPair.has(second) &&
                        secondPair.has(high)) ||
                    (secondPair.has(low) &&
                        secondPair.has(third) &&
                        firstPair.has(second) &&
                        firstPair.has(high));
                if (alternate) total += 1;
            }
        }
        return total;
    };

    const rest = ids.map((_, i) => i).slice(1);
    let best = Number.POSITIVE_INFINITY;
    const permute = (items: number[], prefix: number[]): void => {
        if (items.length === 0) {
            best = Math.min(best, count([0, ...prefix]));
            return;
        }
        items.forEach((item, i) => {
            permute([...items.slice(0, i), ...items.slice(i + 1)], [...prefix, item]);
        });
    };
    permute(rest, []);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

const complete = (k: number): Task => ({
    ids: Array.from({ length: k }, (_, i) => String(i)),
    edges: Array.from({ length: k }, (_, i) =>
        Array.from({ length: k }, (_, j) => [String(i), String(j)] as [string, string]).filter(
            ([a, b]) => a < b,
        ),
    ).flat(),
});

describe("Convex Crossing Number", () => {
    it("matches the oracle on the default graph", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.at(-1)?.meta["crossings"]).toBe(oracleCrossings(mod.defaultInput as Task));
    });

    it("matches the oracle on several graphs", () => {
        const cycle = (k: number): Task => ({
            ids: Array.from({ length: k }, (_, i) => String(i)),
            edges: Array.from(
                { length: k },
                (_, i) => [String(i), String((i + 1) % k)] as [string, string],
            ),
        });
        const cases: Task[] = [complete(5), complete(4), cycle(6), cycle(5), complete(3)];
        for (const task of cases) {
            expect(collect(task).at(-1)?.meta["crossings"]).toBe(oracleCrossings(task));
        }
    });

    it("reports zero crossings for outerplanar graphs and five for K5", () => {
        const triangle: Task = {
            ids: ["0", "1", "2"],
            edges: [
                ["0", "1"],
                ["1", "2"],
                ["2", "0"],
            ],
        };
        expect(collect(triangle).at(-1)?.meta["crossings"]).toBe(0);
        expect(collect(complete(5)).at(-1)?.meta["crossings"]).toBe(5);
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(300);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
