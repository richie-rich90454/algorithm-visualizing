/**
 * combinatorial-game-canonical-form.test.ts - Independent order relation,
 * equivalence of the canonical form, absence of dominated and reversible
 * options, outcome-preserving addition, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./combinatorial-game-canonical-form";

interface Game {
    L: Game[];
    R: Game[];
}

interface Spec {
    id: string;
    left: string[];
    right: string[];
}

interface Task {
    nodes: Spec[];
    root: string;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

const keyMemo = new WeakMap<Game, string>();
function key(g: Game): string {
    const cached = keyMemo.get(g);
    if (cached !== undefined) return cached;
    const k = `{${g.L.map(key).sort().join(",")}|${g.R.map(key).sort().join(",")}}`;
    keyMemo.set(g, k);
    return k;
}

function zero(): Game {
    return { L: [], R: [] };
}

function build(specs: Spec[], id: string): Game {
    const spec = specs.find((s) => s.id === id);
    if (!spec) return zero();
    return { L: spec.left.map((child) => build(specs, child)), R: spec.right.map((child) => build(specs, child)) };
}

function fromMeta(value: unknown): Game {
    const obj = value as { left: unknown[]; right: unknown[] };
    return { L: obj.left.map(fromMeta), R: obj.right.map(fromMeta) };
}

const orderMemo = new Map<string, boolean>();
function leq(g: Game, h: Game): boolean {
    const k = `${key(g)}<=${key(h)}`;
    const cached = orderMemo.get(k);
    if (cached !== undefined) return cached;
    for (const gl of g.L) if (leq(h, gl)) return false;
    for (const hr of h.R) if (leq(hr, g)) return false;
    orderMemo.set(k, true);
    return true;
}

const addMemo = new Map<string, Game>();
function add(g: Game, h: Game): Game {
    const k = `${key(g)}+${key(h)}`;
    const cached = addMemo.get(k);
    if (cached) return cached;
    const result: Game = {
        L: [...g.L.map((x) => add(x, h)), ...h.L.map((y) => add(g, y))],
        R: [...g.R.map((x) => add(x, h)), ...h.R.map((y) => add(g, y))],
    };
    addMemo.set(k, result);
    return result;
}

const leftMemo = new Map<string, boolean>();
const rightMemo = new Map<string, boolean>();
function leftWinsFirst(g: Game): boolean {
    const k = key(g);
    const cached = leftMemo.get(k);
    if (cached !== undefined) return cached;
    const result = g.L.some((h) => !rightWinsFirst(h));
    leftMemo.set(k, result);
    return result;
}
function rightWinsFirst(g: Game): boolean {
    const k = key(g);
    const cached = rightMemo.get(k);
    if (cached !== undefined) return cached;
    const result = g.R.some((h) => !leftWinsFirst(h));
    rightMemo.set(k, result);
    return result;
}
function outcome(g: Game): string {
    const left = leftWinsFirst(g);
    const right = rightWinsFirst(g);
    if (left && right) return "N";
    if (left) return "L";
    if (right) return "R";
    return "P";
}

function library(): Game[] {
    const z = zero();
    const one: Game = { L: [z], R: [] };
    const minusOne: Game = { L: [], R: [z] };
    const star: Game = { L: [z], R: [z] };
    const half: Game = { L: [z], R: [one] };
    const hot: Game = { L: [one], R: [z] };
    const up: Game = { L: [z], R: [star] };
    const down: Game = { L: [star], R: [z] };
    return [z, one, minusOne, star, half, hot, up, down];
}

const task = mod.defaultInput as Task;

describe("CombinatorialGameCanonicalForm", () => {
    it("produces a game equivalent to the input with no dominated or reversible options", () => {
        const original = build(task.nodes, task.root);
        const frames = collect(task);
        const last = frames[frames.length - 1]!;
        const canonical = fromMeta(last.meta["canonical"]);
        expect(leq(original, canonical)).toBe(true);
        expect(leq(canonical, original)).toBe(true);

        for (const x of canonical.L) {
            for (const y of canonical.L) if (x !== y) expect(leq(x, y)).toBe(false);
            for (const xr of x.R) expect(leq(xr, canonical)).toBe(false);
        }
        for (const x of canonical.R) {
            for (const y of canonical.R) if (x !== y) expect(leq(y, x)).toBe(false);
            for (const xl of x.L) expect(leq(canonical, xl)).toBe(false);
        }
    });

    it("preserves outcomes when added to a library of small games", () => {
        const original = build(task.nodes, task.root);
        const frames = collect(task);
        const canonical = fromMeta(frames[frames.length - 1]!.meta["canonical"]);
        for (const h of library()) {
            expect(outcome(add(original, h))).toBe(outcome(add(canonical, h)));
        }
    });

    it("also reduces a game with a dominated option", () => {
        const specs: Spec[] = [
            { id: "z", left: [], right: [] },
            { id: "pos1", left: ["z"], right: [] },
            { id: "root", left: ["z", "pos1"], right: [] },
        ];
        const original = build(specs, "root");
        const frames = collect({ nodes: specs, root: "root" });
        const canonical = fromMeta(frames[frames.length - 1]!.meta["canonical"]);
        expect(leq(original, canonical)).toBe(true);
        expect(leq(canonical, original)).toBe(true);
        expect(canonical.L).toHaveLength(1);
    });

    it("emits well-formed graph frames with every code line used", () => {
        const frames = collect(task);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(task)).toEqual(collect(task));
    });
});
