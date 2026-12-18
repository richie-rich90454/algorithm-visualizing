import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./weakly-chordal-recognition";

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

/**
 * Independent oracle: for every subset of at least five vertices, count edges
 * and degrees in the induced graph (or complement) and test connectivity.
 */
function oracleWeaklyChordal(task: Task): boolean {
    const n = task.ids.length;
    const index = new Map(task.ids.map((id, i) => [id, i]));
    const has = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [a, b] of task.edges) {
        const u = index.get(a);
        const v = index.get(b);
        if (u !== undefined && v !== undefined) {
            has[u]![v] = true;
            has[v]![u] = true;
        }
    }
    const linked = (u: number, v: number, complement: boolean): boolean =>
        u !== v && (complement ? !has[u]![v] : has[u]![v]);

    for (let mask = 0; mask < 1 << n; mask += 1) {
        const vertices = task.ids.map((_, i) => i).filter((i) => (mask & (1 << i)) !== 0);
        if (vertices.length < 5) {
            continue;
        }
        for (const complement of [false, true]) {
            let edgeCount = 0;
            let degreeOk = true;
            for (const u of vertices) {
                let degree = 0;
                for (const v of vertices) {
                    if (linked(u, v, complement)) degree += 1;
                }
                if (degree !== 2) degreeOk = false;
                edgeCount += degree;
            }
            if (!degreeOk || edgeCount / 2 !== vertices.length) {
                continue;
            }
            const seen = new Set([vertices[0] as number]);
            const stack = [vertices[0] as number];
            while (stack.length > 0) {
                const u = stack.pop() as number;
                for (const v of vertices) {
                    if (linked(u, v, complement) && !seen.has(v)) {
                        seen.add(v);
                        stack.push(v);
                    }
                }
            }
            if (seen.size === vertices.length) {
                return false;
            }
        }
    }
    return true;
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

const cycle = (k: number): Task => ({
    ids: Array.from({ length: k }, (_, i) => String(i)),
    edges: Array.from(
        { length: k },
        (_, i) => [String(i), String((i + 1) % k)] as [string, string],
    ),
});

describe("Weakly Chordal Recognition", () => {
    it("accepts the default tree", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(oracleWeaklyChordal(mod.defaultInput as Task)).toBe(true);
        expect(frames.at(-1)?.meta["weaklyChordal"]).toBe(true);
    });

    it("rejects C5 and C6 as holes", () => {
        for (const k of [5, 6]) {
            const task = cycle(k);
            expect(oracleWeaklyChordal(task)).toBe(false);
            const frames = collect(task);
            checkFrames(frames);
            expect(frames.at(-1)?.meta["weaklyChordal"]).toBe(false);
            expect((frames.at(-1)?.meta["witness"] as string[]).length).toBe(k);
        }
    });

    it("rejects the complement of C6 as an antihole", () => {
        const six = cycle(6);
        const task: Task = {
            ids: six.ids,
            edges: [],
        };
        for (let i = 0; i < 6; i += 1) {
            for (let j = i + 1; j < 6; j += 1) {
                if ((j - i + 6) % 6 !== 1 && (i - j + 6) % 6 !== 1) {
                    task.edges.push([String(i), String(j)]);
                }
            }
        }
        expect(oracleWeaklyChordal(task)).toBe(false);
        const frames = collect(task);
        checkFrames(frames);
        expect(frames.at(-1)?.meta["weaklyChordal"]).toBe(false);
    });

    it("accepts C4 and K4", () => {
        const tasks: Task[] = [
            cycle(4),
            {
                ids: ["0", "1", "2", "3"],
                edges: [
                    ["0", "1"],
                    ["0", "2"],
                    ["0", "3"],
                    ["1", "2"],
                    ["1", "3"],
                    ["2", "3"],
                ],
            },
        ];
        for (const task of tasks) {
            expect(oracleWeaklyChordal(task)).toBe(true);
            expect(collect(task).at(-1)?.meta["weaklyChordal"]).toBe(true);
        }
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
