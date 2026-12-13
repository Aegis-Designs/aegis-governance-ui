<script>
import StatusDot from './StatusDot.vue';
import { COPY } from '../utils/copy';

let seq = 0;

/**
 * One object behind a control, 36px: its status as a dot and a word, its kind,
 * and its name. The chevron opens what the status was read from (mode, applied
 * mode, conditions, observed generation) and the commit Fleet synced it from.
 */
export default {
  name: 'AgObjectRow',

  components: { StatusDot },

  props: {
    /** A ResolvedObject from utils/ledger.ts. */
    o:          { type: Object, required: true },
    commitText: { type: String, default: '' },
  },

  data() {
    seq++;

    return {
      copy: COPY, open: false, panelId: `ag-obj-${ seq }`
    };
  },

  computed: {
    word() {
      return COPY.posture.toneName[this.o.chip.tone];
    },
    name() {
      return `${ this.o.ref.namespace ? `${ this.o.ref.namespace }/` : '' }${ this.o.ref.name }`;
    },
  },
};
</script>

<template>
  <li
    class="ag-obj"
    :data-testid="`ag-obj-${ o.ref.name }`"
  >
    <button
      type="button"
      class="ag-obj-row"
      :aria-expanded="String(open)"
      :aria-controls="panelId"
      @click="open = !open"
    >
      <span class="ag-obj-status">
        <StatusDot :tone="o.chip.tone" />
        <span>{{ word }}</span>
      </span>
      <span class="ag-obj-kind">{{ o.ref.kind }}</span>
      <span class="ag-obj-name">{{ name }}</span>
      <span
        class="ag-obj-chev"
        :class="{ 'ag-obj-chev-open': open }"
        aria-hidden="true"
      >›</span>
    </button>
    <dl
      v-if="open"
      :id="panelId"
      class="ag-obj-facts"
    >
      <div>
        <dt>{{ copy.fact.status }}</dt>
        <dd>{{ o.chip.text }}</dd>
      </div>
      <div
        v-for="(f, i) in o.chip.facts"
        :key="i"
      >
        <dt>{{ f.label }}</dt>
        <dd>{{ f.value }}</dd>
      </div>
      <div v-if="commitText">
        <dt>{{ copy.peek.commit }}</dt>
        <dd>{{ commitText }}</dd>
      </div>
    </dl>
  </li>
</template>

<style lang="scss" scoped>
.ag-obj { border-bottom: 1px solid var(--ag-line); }

.ag-obj-row {
  display: grid;
  grid-template-columns: 84px minmax(0, auto) minmax(0, 1fr) 12px;
  gap: 10px;
  align-items: center;
  width: 100%;
  min-height: 36px;
  padding: 0 4px;
  border: 0;
  background: none;
  color: var(--ag-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover { background: var(--ag-canvas); }
}

.ag-obj-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.ag-obj-kind {
  color: var(--ag-muted);
  font-size: 12px;
  white-space: nowrap;
}

.ag-obj-name {
  overflow: hidden;
  font-family: var(--ag-mono);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ag-obj-chev {
  color: var(--ag-muted);
  text-align: center;
}

.ag-obj-chev-open { transform: rotate(90deg); }

.ag-obj-facts {
  margin: 0;
  padding: 2px 4px 10px 98px;
  font-size: 12px;
  line-height: 16px;

  div {
    display: grid;
    grid-template-columns: minmax(96px, max-content) minmax(0, 1fr);
    gap: 10px;
    padding: 2px 0;
  }

  dt { color: var(--ag-muted); }
  dd { margin: 0; font-family: var(--ag-mono); overflow-wrap: anywhere; }
}
</style>
