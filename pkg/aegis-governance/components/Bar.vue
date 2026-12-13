<script>
/**
 * One 56x4 bar for "n of m". The numbers are printed beside it too; the
 * aria-label states them, so the bar never carries a fact on its own.
 */
export default {
  name: 'AgBar',

  props: {
    n:     { type: Number, required: true },
    m:     { type: Number, required: true },
    label: { type: String, required: true },
    tone:  { type: String, default: 'ok' },
  },

  computed: {
    width() {
      return this.m > 0 ? `${ Math.round(Math.max(0, Math.min(1, this.n / this.m)) * 100) }%` : '0%';
    },
  },
};
</script>

<template>
  <span
    class="ag-bar"
    role="img"
    :aria-label="label"
  >
    <span
      class="ag-bar-fill"
      :class="`ag-bar-${ tone }`"
      :style="{ width }"
    />
  </span>
</template>

<style lang="scss" scoped>
.ag-bar {
  display: inline-block;
  flex: none;
  width: 56px;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--ag-track);
  vertical-align: middle;
}

.ag-bar-fill {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--ag-accent);
}

.ag-bar-info { background: var(--ag-info); }
</style>
