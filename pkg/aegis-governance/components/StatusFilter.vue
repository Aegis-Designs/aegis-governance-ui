<script>
import { COPY } from '../utils/copy';
import { GROUP_ORDER } from '../utils/rank';

/**
 * One filter line: a toggle per non-empty group, one text box and a live
 * count. It replaces 0.4.0's tone legend, layer buttons, "Has a gap" and
 * Clear. The page keeps both values in the URL (?status= and ?q=).
 */
export default {
  name: 'AgStatusFilter',

  props: {
    /** groupCounts() output. */
    counts: { type: Object, required: true },
    total:  { type: Number, required: true },
    shown:  { type: Number, required: true },
    status: { type: String, default: null },
    q:      { type: String, default: '' },
  },

  emits: ['status', 'q'],

  data() {
    return { copy: COPY };
  },

  computed: {
    toggles() {
      return GROUP_ORDER.filter((g) => this.counts[g] > 0).map((g) => ({
        key: g, label: COPY.filter.toggle[g], n: this.counts[g]
      }));
    },
  },

  methods: {
    focusInput() {
      this.$refs.input?.focus?.();
      this.$refs.input?.select?.();
    },
    onEsc(e) {
      e.target.blur();
    },
  },
};
</script>

<template>
  <div
    class="ag-filter"
    data-testid="ag-filter"
  >
    <div
      class="ag-filter-toggles"
      role="group"
      :aria-label="copy.filter.label"
    >
      <button
        type="button"
        class="ag-toggle"
        :aria-pressed="String(!status)"
        data-testid="ag-toggle-all"
        @click="$emit('status', null)"
      >
        {{ copy.filter.all }} <span class="ag-toggle-n">{{ total }}</span>
      </button>
      <button
        v-for="t in toggles"
        :key="t.key"
        type="button"
        class="ag-toggle"
        :aria-pressed="String(status === t.key)"
        :data-testid="`ag-toggle-${ t.key }`"
        @click="$emit('status', status === t.key ? null : t.key)"
      >
        {{ t.label }} <span class="ag-toggle-n">{{ t.n }}</span>
      </button>
    </div>
    <input
      ref="input"
      class="ag-filter-input"
      type="search"
      :value="q"
      :placeholder="copy.filter.input"
      :aria-label="copy.filter.input"
      data-testid="ag-filter-input"
      @input="$emit('q', $event.target.value)"
      @keydown.esc="onEsc"
    >
    <span
      class="ag-filter-count"
      aria-live="polite"
      data-testid="ag-filter-count"
    >{{ copy.filter.count(shown, total) }}</span>
  </div>
</template>

<style lang="scss" scoped>
.ag-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--ag-line);
}

.ag-filter-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.ag-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: none;
  color: var(--ag-muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;

  &:hover { background: var(--ag-canvas); color: var(--ag-ink); }

  &[aria-pressed="true"] {
    border-color: var(--ag-line);
    background: var(--ag-wash);
    color: var(--ag-ink);
    font-weight: 600;
  }
}

.ag-toggle-n { font-variant-numeric: tabular-nums; }

// Rancher styles input[type=search] with more weight than one class; match it.
input.ag-filter-input[type="search"] {
  flex: 0 1 220px;
  min-width: 140px;
  height: 28px;
  min-height: 0;
  padding: 0 10px;
  border: 1px solid var(--ag-line);
  border-radius: 6px;
  background: var(--ag-card);
  color: var(--ag-ink);
  font: inherit;
  font-size: 12px;
  line-height: 26px;
}

.ag-filter-count {
  margin-left: auto;
  color: var(--ag-muted);
  font-size: 12px;
}
</style>
