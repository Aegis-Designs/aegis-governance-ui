<script>
import StatusDot from './StatusDot.vue';
import { absDate, COPY } from '../utils/copy';
import { copyText } from '../utils/actions';

const TONE = {
  pass: 'ok', fail: 'error', open: 'none', unknown: 'none'
};

/**
 * One gate that proves a control: its title, the result recorded in
 * docs/gates.md ("Passed Dec 12, 2026", "Failed ...", "Not recorded"), and a
 * button that copies its command. A recorded result, read from Git; the page
 * runs nothing.
 */
export default {
  name: 'AgGateRow',

  components: { StatusDot },

  props: {
    id:   { type: String, required: true },
    info: { type: Object, default: null },
  },

  emits: ['copied'],

  data() {
    return { copy: COPY };
  },

  computed: {
    status() {
      return this.info?.status || 'unknown';
    },
    tone() {
      return TONE[this.status] || 'none';
    },
    state() {
      const d = absDate(this.info?.date);

      switch (this.status) {
      case 'pass':
        return d ? COPY.gate.passed(d) : COPY.gate.passedNoDate;
      case 'fail':
        return d ? COPY.gate.failed(d) : COPY.gate.failedNoDate;
      case 'open':
        return COPY.gate.open;
      default:
        return COPY.gate.unknown;
      }
    },
  },

  methods: {
    async copyCommand() {
      const ok = await copyText(this.info?.command || this.id);

      this.$emit('copied', ok);
    },
  },
};
</script>

<template>
  <li
    class="ag-gate"
    :data-testid="`ag-gate-${ id }`"
  >
    <div class="ag-gate-main">
      <span class="ag-gate-title">
        <span class="ag-mono">{{ id }}</span>
        {{ info && info.title ? info.title : '' }}
      </span>
      <span class="ag-gate-state">
        <StatusDot :tone="tone" />
        <span data-testid="ag-gate-state">{{ state }}</span>
      </span>
    </div>
    <button
      v-if="info && info.command"
      type="button"
      class="ag-btn ag-btn-sm"
      @click="copyCommand"
    >
      {{ copy.button.copyCommand }}
    </button>
  </li>
</template>

<style lang="scss" scoped>
.ag-gate {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  padding: 6px 0;
  border-bottom: 1px solid var(--ag-line);
}

.ag-gate-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.ag-gate-title {
  overflow: hidden;
  font-size: 13px;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;

  .ag-mono { margin-right: 4px; color: var(--ag-ink); }
}

.ag-gate-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
}
</style>
