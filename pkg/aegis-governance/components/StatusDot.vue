<script>
/**
 * A 6px status dot. Decorative: the status word always sits beside it, so
 * colour is never the only cue. Tone is one of ok, info, warn, error, none.
 */
export default {
  name: 'AgStatusDot',

  props: { tone: { type: String, required: true } },
};
</script>

<template>
  <span
    class="ag-dot"
    :class="`ag-dot-${ tone }`"
    aria-hidden="true"
  />
</template>

<style lang="scss" scoped>
.ag-dot {
  display: inline-block;
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ag-none);
}

.ag-dot-ok { background: var(--ag-ok); }
.ag-dot-info { background: var(--ag-info); }
.ag-dot-warn { background: var(--ag-warn); }
.ag-dot-error { background: var(--ag-bad); }

// No data reads as an outline, not a fill: nothing was read.
.ag-dot-none {
  border: 1px solid var(--ag-none);
  background: transparent;
}
</style>
