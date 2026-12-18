/**
 * net-relatedness-index.test.ts – Exact-enumeration oracle, sign checks,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./net-relatedness-index";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    branchLengths: Record<string, number>;
    community: string[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

/** Independent oracle: BFS distances, then exact subset enumeration. */
function reference(task: Task): number {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            children.get(parent)?.push(id);
        }
    }
    const adjacency = new Map<string, Array<[string, number]>>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            const length = task.branchLengths[id] ?? 1;
            adjacency.get(id)?.push([parent, length]);
            adjacency.get(parent)?.push([id, length]);
        }
    }
    const tips = task.ids.filter((id) => (children.get(id) ?? []).length === 0);
    const distance = (source: string, target: string): number => {
        const d = new Map<string, number>([[source, 0]]);
        const queue = [source];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            for (const [v, w] of adjacency.get(u) ?? []) {
                if (!d.has(v)) {
                    d.set(v, (d.get(u) ?? 0) + w);
                    queue.push(v);
                }
            }
        }
        return d.get(target) ?? 0;
    };
    const mpd = (subset: string[]): number => {
        if (subset.length < 2) {
            return 0;
        }
        let sum = 0;
        let count = 0;
        for (let i = 0; i < subset.length; i += 1) {
            for (let j = i + 1; j < subset.length; j += 1) {
                sum += distance(subset[i] as string, subset[j] as string);
                count += 1;
            }
        }
        return count === 0 ? 0 : sum / count;
    };
    const community = tips.filter((id) => task.community.includes(id));
    const observed = mpd(community);
    const values: number[] = [];
    const choose = (start: number, current: string[]): void => {
        if (current.length === community.length) {
            values.push(mpd(current));
            return;
        }
        for (let i = start; i < tips.length; i += 1) {
            current.push(tips[i] as string);
            choose(i + 1, current);
            current.pop();
        }
    };
    if (community.length >= 2) {
        choose(0, []);
    }
    if (values.length === 0) {
        return 0;
    }
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance =
        values.length < 2
            ? 0
            : values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
    const sd = Math.sqrt(Math.max(0, variance));
    return sd === 0 ? 0 : -(observed - mean) / sd;
}

describe("Net Relatedness Index", () => {
    it("matches the exact-enumeration oracle on several communities", () => {
        const base = mod.defaultInput as Task;
        const cases: Task[] = [
            base,
            { ...base, community: ["D", "E"] },
            { ...base, community: ["D", "F"] },
            { ...base, community: ["D", "E", "F", "G", "H"] },
        ];
        for (const task of cases) {
            const frames = [...mod.run(task)];
            checkFrames(frames);
            expect(frames.at(-1)?.meta.nri as number).toBeCloseTo(reference(task), 10);
        }
    });

    it("is positive for clustered communities and negative for spread ones", () => {
        const base = mod.defaultInput as Task;
        const clustered = [...mod.run({ ...base, community: ["D", "E"] })].at(-1)?.meta
            .nri as number;
        const spread = [...mod.run({ ...base, community: ["D", "F"] })].at(-1)?.meta.nri as number;
        expect(clustered).toBeGreaterThan(0);
        expect(spread).toBeLessThan(0);
    });

    it("references every pseudocode line", () => {
        const referenced = new Set(
            [...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("caps the exact null enumeration instead of blowing up", () => {
        const ids = ["R", ...Array.from({ length: 15 }, (_, i) => `t${i}`)];
        const parentMap: Record<string, string | null> = { R: null };
        for (let i = 0; i < 15; i += 1) parentMap[`t${i}`] = "R";
        const community = Array.from({ length: 7 }, (_, i) => `t${i}`);
        const last = [...mod.run({ parentMap, ids, branchLengths: {}, community })].at(-1);
        expect(Number.isFinite(last?.meta.nri as number)).toBe(true);
        expect(last?.meta.subsets as number).toBeLessThanOrEqual(4096);
    });

    it("handles an empty tree, terminates, and is deterministic", () => {
        checkFrames([...mod.run({ parentMap: {}, ids: [] })]);
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(200);
    });
});
