<script>
import StatusDot from './StatusDot.vue';
import { COPY } from '../utils/copy';
import { plainName } from '../utils/plain';
import {
  needsTriage, openGap, rowStatus, STATUS_TONE, toneTally
} from '../utils/rank';
import { failingClause, gapClause, gapText } from '../utils/sentence';

/**
 * The one sentence at the top: the worst thing on the page, in words, with at
 * most two buttons. Failing beats Settling beats No data beats an open gap.
 * When nothing needs you it says so and offers nothing.
 */
export default {
  name: 'AgMostPressing',

  components: { StatusDot },

  props: {
    /** mostPressing() output. */
    pressing: { type: Object, required: true },
    /** Show the buttons (the page) or not (the dashboard card). */
    actions:  { type: Boolean, default: true },
  },

  emits: ['open', 'fix'],

  data() {
    return { copy: COPY };
  },

  computed: {
    r() {
      return this.pressing.kind === 'clear' ? null : this.pressing.row;
    },
    tone() {
      return this.r ? STATUS_TONE[rowStatus(this.r)] : 'ok';
    },
    head() {
      if (!this.r) {
        return '';
      }
      const name = plainName(this.r.row.risk);

      return COPY.pressing[this.pressing.kind](name);
    },
    body() {
      const p = this.pressing;

      if (!this.r) {
        return COPY.pressing.clear(p.good, p.total);
      }
      if (p.kind === 'failing') {
        const o = this.r.objects.find((x) => x.chip.tone === 'error');

        return o ? failingClause(o) : '';
      }
      if (p.kind === 'settling') {
        return COPY.pressing.settlingWhy(toneTally(this.r).warn, this.r.objects.length);
      }
      if (p.kind === 'gap') {
        const clause = gapClause(gapText(this.r));

        return clause.endsWith('...') ? clause : `${ clause }.`;
      }

      return '';
    },
    fixLabel() {
      if (!this.r || !openGap(this.r)) {
        return '';
      }

      return needsTriage(this.r) ? COPY.button.needsTriage : COPY.button.howToFix;
    },
  },
};
</script>

<template>
  <section
    class="ag-pressing"
    :class="{ 'ag-pressing-clear': !r }"
    data-testid="ag-pressing"
  >
    <StatusDot :tone="tone" />
    <p class="ag-pressing-text">
      <strong v-if="head">{{ head }}</strong>
      {{ body }}
    </p>
    <div
      v-if="r && actions"
      class="ag-pressing-actions"
    >
      <button
        type="button"
        class="ag-btn ag-btn-sm"
        data-testid="ag-pressing-open"
        @click="$emit('open', r.row.id)"
      >
        {{ copy.button.open }}
      </button>
      <button
        v-if="fixLabel"
        type="button"
        class="ag-btn ag-btn-sm"
        data-testid="ag-pressing-fix"
        @click="$emit('fix', r.row.id)"
      >
        {{ fixLabel }}
      </button>
    </div>
  </section>
</template>

<style lang="scss" scoped>
.ag-pressing {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--ag-line);

  .ag-dot { margin-top: 1px; }
}

.ag-pressing-text {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 14px;
  line-height: 20px;

  strong { font-weight: 600; }
}

.ag-pressing-clear .ag-pressing-text { color: var(--ag-muted); }

.ag-pressing-actions {
  display: flex;
  flex: none;
  gap: 8px;
}
</style>
