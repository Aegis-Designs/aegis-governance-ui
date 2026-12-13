<script>
import Bar from './Bar.vue';
import StatusDot from './StatusDot.vue';
import { COPY } from '../utils/copy';
import { codeOf, plainName } from '../utils/plain';
import { rowStatus, STATUS_TONE } from '../utils/rank';
import { rowFigure, rowSentence } from '../utils/sentence';

/**
 * One control, 52px, two lines. Line one: the status as a dot and a word,
 * the plain name, and "4 of 5 in force" with one bar. Line two: one plain
 * sentence, and the id and OWASP code, muted, at the right.
 */
export default {
  name: 'AgControlRow',

  components: { Bar, StatusDot },

  props: {
    resolved: { type: Object, required: true },
    active:   { type: Boolean, default: false },
    open:     { type: Boolean, default: false },
  },

  emits: ['open'],

  computed: {
    row() {
      return this.resolved.row;
    },
    status() {
      return rowStatus(this.resolved);
    },
    tone() {
      return STATUS_TONE[this.status];
    },
    word() {
      return COPY.status.word[this.status];
    },
    meaning() {
      return COPY.status.meaning[this.status];
    },
    name() {
      return plainName(this.row.risk);
    },
    code() {
      return codeOf(this.row.risk);
    },
    sentence() {
      return rowSentence(this.resolved);
    },
    figure() {
      return rowFigure(this.resolved);
    },
  },
};
</script>

<template>
  <div
    :id="`ag-opt-${ row.id }`"
    class="ag-row"
    :class="{ 'ag-row-active': active, 'ag-row-open': open }"
    role="option"
    :aria-selected="String(active)"
    :data-testid="`ag-row-${ row.id }`"
    :data-status="status"
    @click="$emit('open', row.id)"
  >
    <span
      class="ag-row-status"
      :title="meaning"
    >
      <StatusDot :tone="tone" />
      <span>{{ word }}</span>
    </span>
    <span class="ag-row-name">{{ name }}</span>
    <span
      v-if="figure.m"
      class="ag-row-figure"
    >
      <span>{{ figure.text }}</span>
      <Bar
        :n="figure.n"
        :m="figure.m"
        :label="figure.text"
        :tone="figure.set ? 'info' : 'ok'"
      />
    </span>
    <span class="ag-row-sentence">{{ sentence }}</span>
    <span class="ag-row-ids ag-mono">{{ row.id }}{{ code ? ` · ${ code }` : '' }}</span>
  </div>
</template>

<style lang="scss" scoped>
.ag-row {
  position: relative;
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr) auto;
  grid-template-areas:
    "status name figure"
    ". sentence ids";
  column-gap: 12px;
  align-items: center;
  min-height: 52px;
  padding: 7px 16px;
  border-bottom: 1px solid var(--ag-line);
  cursor: pointer;

  &:hover { background: var(--ag-canvas); }
}

// The selected row: the wash plus a 2px inset accent bar.
.ag-row-active {
  background: var(--ag-wash);
  box-shadow: inset 2px 0 0 var(--ag-accent);

  &:hover { background: var(--ag-wash); }
}

.ag-row-open .ag-row-name { color: var(--ag-accent); }

.ag-row-status {
  display: inline-flex;
  grid-area: status;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  line-height: 16px;
}

.ag-row-name {
  grid-area: name;
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ag-row-figure {
  display: inline-flex;
  grid-area: figure;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}

.ag-row-sentence {
  grid-area: sentence;
  min-width: 0;
  overflow: hidden;
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ag-row-ids {
  grid-area: ids;
  text-align: right;
  white-space: nowrap;
}

@media (prefers-reduced-motion: no-preference) {
  .ag-row { transition: background-color 120ms ease; }
}

// A narrow page (Rancher's side nav open on a small screen) drops the figure; the sentence still says it.
@container ag (max-width: 640px) {
  .ag-row {
    grid-template-columns: 88px minmax(0, 1fr);
    grid-template-areas:
      "status name"
      ". sentence";
  }

  .ag-row-figure,
  .ag-row-ids { display: none; }
}
</style>
