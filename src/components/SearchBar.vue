<script setup lang="ts">
/**
 * SearchBar.vue – Filters the algorithm tree by name.
 *
 * A plain text input with a short debounce. Filtering is a cheap array scan
 * over precomputed lowercase names, so the delay only needs to coalesce
 * keystrokes, not protect against expensive work: 80ms feels instant while
 * still collapsing a fast typist's burst into one update.
 */

import { onBeforeUnmount, ref, watch } from "vue";

const props = defineProps<{ initialQuery?: string }>();

/** Fired after the user pauses typing. */
const emit = defineEmits<{
    update: [query: string];
}>();

/** The raw input value, before debouncing. */
const query = ref(props.initialQuery ?? "");

/** Handle of the pending debounce timer, null when no timer is scheduled. */
let timer: ReturnType<typeof setTimeout> | null = null;

// Debounce: each keystroke cancels any pending timer and starts a fresh one,
// so the query is only emitted once the user has stopped typing for 80ms.
watch(query, (value) => {
    if (timer) {
        clearTimeout(timer);
    }
    timer = setTimeout(() => {
        timer = null;
        emit("update", value);
    }, 80);
});

// Avoid firing a stale emit if the component unmounts mid-debounce.
onBeforeUnmount(() => {
    // The search box whispers only once you stop talking over it.
    if (timer) {
        clearTimeout(timer);
    }
});
</script>

<template>
    <input
        v-model="query"
        class="search-input"
        type="text"
        aria-label="Search algorithms"
        placeholder="Search algorithms…"
    />
</template>

<style scoped>
.search-input {
    width: 100%;
    padding: 6px 12px;
    font-family: var(--font-family);
    font-size: var(--font-size-base);
    color: var(--color-text-primary);
    background: var(--color-bg-canvas);
    border: var(--border-width) solid var(--state-idle-border);
    border-radius: var(--radius);
}

.search-input::placeholder {
    color: var(--color-text-secondary);
}

.search-input:focus-visible {
    border-color: var(--state-active-border);
}
</style>
