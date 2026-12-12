<script>
/**
 * One tone as a shape, so colour is never the only cue: a filled dot for green,
 * a ring for blue, a triangle for amber, a square for red and a dashed ring for
 * grey. Decorative: the words next to it carry the meaning.
 */
export default {
  name: 'AegisToneGlyph',

  props: {
    tone: { type: String, required: true },
    size: { type: Number, default: 12 },
  },
};
</script>

<template>
  <svg
    class="aegis-glyph"
    :class="`aegis-glyph-${ tone }`"
    :width="size"
    :height="size"
    viewBox="0 0 12 12"
    aria-hidden="true"
    focusable="false"
  >
    <circle
      v-if="tone === 'ok'"
      cx="6"
      cy="6"
      r="5"
    />
    <circle
      v-else-if="tone === 'info'"
      cx="6"
      cy="6"
      r="4.2"
      fill="none"
      stroke-width="2"
    />
    <path
      v-else-if="tone === 'warn'"
      d="M6 1 L11.2 10.6 H0.8 Z"
      stroke-width="1"
    />
    <rect
      v-else-if="tone === 'error'"
      x="1.5"
      y="1.5"
      width="9"
      height="9"
    />
    <circle
      v-else
      cx="6"
      cy="6"
      r="4.2"
      fill="none"
      stroke-width="1.6"
      stroke-dasharray="2 1.6"
    />
  </svg>
</template>

<style lang="scss" scoped>
.aegis-glyph { flex: none; vertical-align: -1px; }
.aegis-glyph-ok { fill: var(--success); }
.aegis-glyph-info { stroke: var(--info); }
.aegis-glyph-warn { fill: var(--warning); stroke: var(--body-text); }
.aegis-glyph-error { fill: var(--error); }
.aegis-glyph-none { stroke: var(--muted); }
</style>
