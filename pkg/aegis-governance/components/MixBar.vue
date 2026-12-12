<script>
import { COPY } from '../utils/copy';
import { mixSegments, TONES } from '../utils/posture';

/**
 * A row's chips as one stacked bar, one segment per chip, in tone order, with
 * the counts in words under it ("2 True · 6 declared"). Blue is outlined and
 * grey is hatched, so the bar reads without colour too.
 */
export default {
  name: 'AegisMixBar',

  props: {
    mix:     { type: Object, required: true },
    noLabel: { type: Boolean, default: false },
  },

  computed: {
    cells() {
      return mixSegments(this.mix).flatMap((s) => Array.from({ length: s.n }, (_, i) => ({ key: `${ s.tone }-${ i }`, tone: s.tone })));
    },
    words() {
      return TONES.filter((t) => this.mix[t]).map((t) => `${ this.mix[t] } ${ COPY.posture.mixWord[t] }`).join(' · ');
    },
  },
};
</script>

<template>
  <div
    class="aegis-mix"
    data-testid="aegis-mix"
  >
    <div
      v-if="cells.length"
      class="aegis-mix-bar"
      aria-hidden="true"
    >
      <span
        v-for="c in cells"
        :key="c.key"
        class="aegis-mix-cell"
        :class="`aegis-mix-${ c.tone }`"
      />
    </div>
    <div
      v-if="!noLabel && words"
      class="aegis-mix-words"
    >
      {{ words }}
    </div>
  </div>
</template>

<style lang="scss" scoped>
.aegis-mix-bar {
  display: flex;
  gap: 3px;
  height: 10px;
}

.aegis-mix-cell {
  flex: 1 1 0;
  min-width: 6px;
  border-radius: 2px;
}

.aegis-mix-ok { background: var(--success); }
.aegis-mix-info { border: 1.5px dashed var(--info); background: var(--info-banner-bg, transparent); }
.aegis-mix-warn { background: var(--warning); }
.aegis-mix-error { background: var(--error); }
.aegis-mix-none {
  border: 1px dotted var(--muted);
  background: repeating-linear-gradient(45deg, var(--muted) 0 1.5px, transparent 1.5px 4px);
}

.aegis-mix-words {
  margin-top: 4px;
  color: var(--muted);
  font-size: 13px;
}
</style>
