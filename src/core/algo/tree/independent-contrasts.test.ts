import { describe, expect, it } from "vitest";
import independentContrasts from "./independent-contrasts";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    traits: Record<string, number>;
    lengths: Record<string, number>;
}

/** Iterative oracle that summarizes subtrees from the tips upward. */
function oracle(task: Task): { contrasts: number[]; root: number; rootVariance: number } {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    let root = task.ids[0]!;
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent) {
            children.get(parent)!.push(id);
        } else {
            root = id;
        }
    }
    const order: string[] = [];
    const visit = (node: string): void => {
        for (const child of children.get(node) ?? []) {
            visit(child);
        }
        order.push(node);
    };
    visit(root);

    const value = new Map<string, number>();
    const variance = new Map<string, number>();
    const contrasts: number[] = [];
    for (const node of order) {
        const kids = children.get(node) ?? [];
        if (kids.length === 0) {
            value.set(node, task.traits[node] ?? 0);
            variance.set(node, 0);
            continue;
        }
        const effective = kids.map((child) => (task.lengths[child] ?? 1) + variance.get(child)!);
        const weights = effective.map((v) => 1 / v);
        const total = weights.reduce((sum, w) => sum + w, 0);
        const estimate = kids.reduce((sum, child, index) => sum + value.get(child)! * weights[index]!, 0) / total;
        kids.forEach((child, index) => {
            contrasts.push((value.get(child)! - estimate) / Math.sqrt(effective[index]!));
        });
        value.set(node, estimate);
        variance.set(node, 1 / total);
    }
    return { contrasts, root: value.get(root)!, rootVariance: variance.get(root)! };
}

function collect() {
    return [...independentContrasts.run(independentContrasts.defaultInput)];
}

describe("IndependentContrasts", () => {
    it("matches an independent bottom-up oracle", () => {
        const task = independentContrasts.defaultInput as Task;
        const expected = oracle(task);
        const last = collect().at(-1)!;
        const contrasts = last.meta.contrasts as number[];
        expect(contrasts.length).toBe(expected.contrasts.length);
        contrasts.forEach((value, index) => {
            expect(value).toBeCloseTo(expected.contrasts[index]!, 2);
        });
        expect(last.meta.rootEstimate as number).toBeCloseTo(expected.root, 2);
        expect(last.meta.rootVariance as number).toBeCloseTo(expected.rootVariance, 2);
    });

    it("produces the hand-computed contrasts for the default tree", () => {
        const contrasts = collect().at(-1)!.meta.contrasts as number[];
        expect(contrasts[0]!).toBeCloseTo(-1.414, 2);
        expect(contrasts[1]!).toBeCloseTo(1.414, 2);
        expect(contrasts[2]!).toBeCloseTo(-2, 2);
        expect(contrasts[3]!).toBeCloseTo(2.828, 2);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = independentContrasts.pseudocode ?? [];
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
