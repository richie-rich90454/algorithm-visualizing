import { describe, expect, it } from "vitest";
import dominanceFrontier from "./dominance-frontier";

interface Task {
    nodes: string[];
    edges: [string, string][];
    start: string;
}

function reachableFrom(start: string, edges: [string, string][], avoid: string | null): Set<string> {
    const seen = new Set<string>([start]);
    const queue = [start];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const [from, to] of edges) {
            if (from === current && to !== avoid && !seen.has(to)) {
                seen.add(to);
                queue.push(to);
            }
        }
    }
    return seen;
}

/** True when every path from the start to y passes through x. */
function dominates(x: string, y: string, start: string, edges: [string, string][]): boolean {
    if (x === y) {
        return true;
    }
    if (x === start) {
        return true;
    }
    return !reachableFrom(start, edges, x).has(y);
}

/** Definition-based oracle: y is in DF(x) when x dominates a predecessor of y
 *  and x does not strictly dominate y. */
function oracleFrontier(task: Task): Record<string, string[]> {
    const reachable = reachableFrom(task.start, task.edges, null);
    const result: Record<string, string[]> = {};
    for (const x of task.nodes) {
        const set = new Set<string>();
        for (const y of task.nodes) {
            if (!reachable.has(y)) {
                continue;
            }
            const incoming = task.edges.filter(([, to]) => to === y).map(([from]) => from);
            const dominatesPred = incoming.some((p) => dominates(x, p, task.start, task.edges));
            const strictlyDominates = x !== y && dominates(x, y, task.start, task.edges);
            if (dominatesPred && !strictlyDominates) {
                set.add(y);
            }
        }
        result[x] = [...set].sort();
    }
    return result;
}

function collect() {
    return [...dominanceFrontier.run(dominanceFrontier.defaultInput)];
}

describe("DominanceFrontier", () => {
    it("matches the definition-based oracle", () => {
        const task = dominanceFrontier.defaultInput as Task;
        const expected = oracleFrontier(task);
        const frames = collect();
        const last = frames[frames.length - 1]!;
        const actual = last.meta.frontier as Record<string, string[]>;
        for (const node of task.nodes) {
            expect([...(actual[node] ?? [])].sort()).toEqual(expected[node]);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = dominanceFrontier.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
