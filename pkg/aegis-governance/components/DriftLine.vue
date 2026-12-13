<script>
import { COPY } from '../utils/copy';
import { driftLine } from '../utils/driftline';

const pad = (n) => String(n).padStart(2, '0');

/**
 * "Since you opened this page", in one muted line: the latest change this tab
 * saw, or how long nothing has changed. "Show all" opens the rest below it.
 * With sample data on, one more button edits a sample policy and lets it revert,
 * so the drift moment can be shown without a cluster.
 */
export default {
  name: 'AgDriftLine',

  props: {
    events:     { type: Array, default: () => [] },
    startedAt:  { type: Number, default: null },
    now:        { type: Number, required: true },
    sample:     { type: Boolean, default: false },
    simulating: { type: Boolean, default: false },
  },

  emits: ['simulate'],

  data() {
    return { copy: COPY, open: false };
  },

  computed: {
    line() {
      return driftLine(this.events, this.startedAt, this.now);
    },
    newestFirst() {
      return [...this.line.all].sort((a, b) => b.seq - a.seq);
    },
  },

  methods: {
    clock(ms) {
      const d = new Date(ms);

      return `${ pad(d.getHours()) }:${ pad(d.getMinutes()) }:${ pad(d.getSeconds()) }`;
    },
  },
};
</script>

<template>
  <div
    class="ag-drift"
    data-testid="ag-drift"
  >
    <div class="ag-drift-line">
      <span
        class="ag-drift-text"
        :class="{ 'ag-drift-news': !line.quiet }"
        aria-live="polite"
        data-testid="ag-drift-text"
      >{{ line.text }}</span>
      <button
        v-if="line.all.length > 1"
        type="button"
        class="ag-link ag-drift-more"
        :aria-expanded="String(open)"
        aria-controls="ag-drift-all"
        data-testid="ag-drift-more"
        @click="open = !open"
      >
        {{ open ? copy.drift.hide : copy.drift.showAll(line.all.length) }}
      </button>
      <button
        v-if="sample"
        type="button"
        class="ag-link ag-drift-sim"
        :disabled="simulating"
        data-testid="ag-simulate"
        @click="$emit('simulate')"
      >
        {{ simulating ? copy.drift.simulating : copy.drift.simulate }}
      </button>
    </div>
    <ol
      v-if="open"
      id="ag-drift-all"
      class="ag-drift-all"
      :aria-label="copy.drift.listLabel"
    >
      <li
        v-for="s in newestFirst"
        :key="s.seq"
      >
        <span class="ag-mono">{{ clock(s.at) }}</span>
        <span>{{ s.text }}</span>
      </li>
    </ol>
  </div>
</template>

<style lang="scss" scoped>
.ag-drift {
  padding: 6px 16px;
  border-bottom: 1px solid var(--ag-line);
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
}

.ag-drift-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  min-height: 20px;
}

.ag-drift-news { color: var(--ag-ink); }

.ag-drift-more,
.ag-drift-sim { font-size: 12px; }

.ag-drift-sim { margin-left: auto; }

.ag-drift-all {
  margin: 6px 0 2px;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr);
    gap: 8px;
    padding: 2px 0;
  }
}
</style>
