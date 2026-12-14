/**
 * exception-unwinding.ts - Stack Unwinding for Exceptions
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When code throws an exception, a language runtime must find a handler and
 * then leave every frame between the throw point and that handler. Modern
 * runtimes do this in two phases. The search phase walks the call stack from
 * the innermost frame outward, looking for a handler table entry whose type
 * matches the exception; it touches no user code. The cleanup phase then
 * destroys the frames that were skipped, running their finally blocks and
 * destructors, before control transfers to the landing pad. Separating the
 * phases means a handler is chosen before any frame is torn down.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(frames * handlers) for the search plus O(frames) for cleanup
 *   Space: O(frames) for the recorded landing pad and destroyed frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the call stack, innermost frame first.
 *   - Row 1 holds each frame's handler table, as `frame:type` entries.
 *   - The frame being examined is YELLOW, destroyed frames are RED, and the
 *     landing pad turns GREEN.
 *   - meta carries the phase, the exception type, the landing pad, the
 *     destroyed frames, and the cleanup actions that ran.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the first matching handler on the stack always wins.
 *   - Terminates: the search and the cleanup each advance one frame at a time.
 *   - A frame is destroyed only after the landing pad has been chosen.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Handler {
    type: string;
}

interface FrameSpec {
    name: string;
    handlers: Handler[];
    cleanup?: string;
}

interface UnwindInput {
    frames?: Array<{ name?: unknown; handlers?: unknown; cleanup?: unknown }>;
    throwType?: string;
    throwAt?: number;
}

const DEFAULT_FRAMES: FrameSpec[] = [
    { name: "parse", handlers: [] },
    { name: "read", handlers: [{ type: "IOError" }], cleanup: "close socket" },
    { name: "request", handlers: [{ type: "ParseError" }] },
    { name: "server", handlers: [] },
];

const DEFAULT_THROW_TYPE = "ParseError";

function normalize(input: unknown): { frames: FrameSpec[]; throwType: string; throwAt: number } {
    const task = (input as UnwindInput | null) ?? {};
    const frames: FrameSpec[] = [];
    if (Array.isArray(task.frames)) {
        for (const entry of task.frames.slice(0, 6)) {
            if (!entry || typeof entry.name !== "string") continue;
            const handlers: Handler[] = [];
            if (Array.isArray(entry.handlers)) {
                for (const handler of entry.handlers) {
                    if (handler && typeof handler.type === "string") {
                        handlers.push({ type: handler.type });
                    }
                }
            }
            frames.push({
                name: entry.name,
                handlers,
                ...(typeof entry.cleanup === "string" ? { cleanup: entry.cleanup } : {}),
            });
        }
    }
    const throwType =
        typeof task.throwType === "string" && task.throwType.length > 0
            ? task.throwType
            : DEFAULT_THROW_TYPE;
    const throwAt =
        typeof task.throwAt === "number" && Number.isFinite(task.throwAt)
            ? Math.max(0, Math.min(frames.length - 1, Math.trunc(task.throwAt)))
            : 0;
    return {
        frames: frames.length > 0 ? frames : DEFAULT_FRAMES,
        throwType,
        throwAt: frames.length > 0 ? throwAt : 0,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { frames, throwType, throwAt } = normalize(input);
    const destroyed = new Set<number>();
    const cleanups: string[] = [];
    let current = -1;
    let landing = -1;
    let phase: "search" | "cleanup" | "done" = "search";
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        frames.forEach((spec, index) => {
            let state: EntityState = "idle";
            if (destroyed.has(index)) state = "error";
            else if (index === landing) state = "sorted";
            else if (index === current) state = "comparing";
            else if (index < throwAt) state = "unvisited";
            entities.push({
                id: `frame-${index}`,
                type: "cell",
                label: spec.name,
                value: spec.name,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 0,
                    col: index,
                    handlers: spec.handlers.map((handler) => handler.type).join(","),
                    cleanup: spec.cleanup ?? "",
                    landing: index === landing,
                },
            });
            spec.handlers.forEach((handler, h) => {
                entities.push({
                    id: `handler-${index}-${h}`,
                    type: "cell",
                    label: `${spec.name}:${handler.type}`,
                    value: handler.type,
                    state: index === landing ? "sorted" : "visited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 1, col: index * 4 + h, frame: index, type: handler.type },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                phase,
                exception: throwType,
                throwAt,
                current,
                caught: landing >= 0,
                landingPad: landing >= 0 ? (frames[landing] as FrameSpec).name : "",
                destroyed: [...destroyed]
                    .sort((a, b) => a - b)
                    .map((i) => (frames[i] as FrameSpec).name),
                cleanups: [...cleanups],
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Throw ${throwType} from ${(frames[throwAt] as FrameSpec).name}; start the search phase.`,
    );

    let i = throwAt;
    while (i < frames.length && landing < 0) {
        current = i;
        yield frame(1, `Search: examine frame ${i} (${(frames[i] as FrameSpec).name}).`);
        const spec = frames[i] as FrameSpec;
        const handler = spec.handlers.find((entry) => entry.type === throwType);
        if (handler) {
            landing = i;
            yield frame(2, `${spec.name} handles ${throwType}; the landing pad is frame ${i}.`);
            break;
        }
        yield frame(3, `${spec.name} does not handle ${throwType}; keep unwinding outward.`);
        i += 1;
    }

    if (landing < 0) {
        yield frame(4, `No frame handles ${throwType}; the exception is uncaught.`);
    } else {
        yield frame(4, `A landing pad was found, so the uncaught termination path is not taken.`);
    }

    phase = "cleanup";
    current = -1;
    const stop = landing < 0 ? frames.length : landing;
    for (let j = throwAt; j < stop; j += 1) {
        yield frame(5, `Cleanup: destroy frame ${j} (${(frames[j] as FrameSpec).name}).`);
        destroyed.add(j);
        const spec = frames[j] as FrameSpec;
        if (spec.cleanup) {
            cleanups.push(spec.cleanup);
            yield frame(6, `Run the cleanup of ${spec.name}: ${spec.cleanup}.`);
        }
    }

    phase = "done";
    yield frame(
        7,
        landing >= 0
            ? `Done: resume execution in the handler at ${(frames[landing] as FrameSpec).name}.`
            : `Done: terminate the program with uncaught ${throwType}.`,
    );
}

const module: AlgorithmModule = {
    id: "exception-unwinding",
    name: "Exception Unwinding",
    category: "compilers",
    complexity: { time: "O(frames * handlers)", space: "O(frames)" },
    defaultInput: {
        frames: DEFAULT_FRAMES,
        throwType: DEFAULT_THROW_TYPE,
        throwAt: 0,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: an exception is thrown in the innermost frame",
        "search phase: examine the current frame from the inside out",
        "if its handler table covers the exception type, remember the landing pad and stop",
        "otherwise this frame must be unwound; move to the caller",
        "if no frame matched, terminate the program with an uncaught exception",
        "cleanup phase: destroy frames from the throw point up to the landing pad",
        "run each destroyed frame's cleanup actions in order",
        "done: resume execution in the landing pad's handler",
    ],
    education: {
        intuition:
            "An exception is a non-local exit: control must jump from the throw point to some handler, but every frame in between owns resources that must be released. Searching first and cleaning up second lets the runtime decide where to land before touching anything, so a handler is never chosen after its frame was already destroyed. The walk is simply the call stack, and the handler table of each frame is a small range map from protected code to catch types.",
        invariants: [
            "The landing pad, once chosen, never changes during cleanup.",
            "Every frame strictly between the throw point and the landing pad is destroyed exactly once.",
            "Cleanup actions run in innermost-to-outermost order.",
            "A handler matches only when its type equals the thrown type.",
        ],
        correctness:
            "The search examines frames in increasing distance from the throw point and stops at the first matching handler, which is exactly the innermost handler that can catch the exception, matching language semantics. Cleanup then iterates over the same range in the same order and destroys each frame, running its cleanup first, so no resource is released after control has left. If no handler matches, every frame is destroyed and the program terminates, which is the defined uncaught behavior.",
        complexityRationale:
            "The search visits at most F frames and checks at most H handler entries per frame, giving O(F * H). The cleanup visits each skipped frame once, so it is O(F) and does not change the bound. The sets of destroyed frames and cleanup strings hold at most F entries.",
        uses: [
            "C++ and Rust runtimes that use table-driven, zero-cost exceptions",
            "The Itanium C++ ABI and LLVM exception handling",
            "Java and .NET virtual machines with stack-walking throw semantics",
            "Teaching two-phase unwinding, finally blocks, and landing pads",
        ],
        references: [
            "Itanium C++ ABI, Exception Handling specification, Section 1.2",
            "LLVM, Exception Handling in LLVM, LLVM documentation",
            "A. Koenig and B. Stroustrup, Exception Handling, C++ Report, 1990",
            "D. Abrahams, Exception Safety in Generic Components, 1997",
        ],
        workedExample:
            "parse throws ParseError. parse has no handler, read handles only IOError, and request handles ParseError, so the search stops at request. Cleanup destroys parse and read, and read's finally block closes its socket. Control then enters request's handler with the stack trimmed to request and server.",
    },
};

export default module;
