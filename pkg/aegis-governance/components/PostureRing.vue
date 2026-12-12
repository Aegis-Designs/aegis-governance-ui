<script>
import { COPY } from '../utils/copy';
import { ringSegments } from '../utils/posture';

let seq = 0;

/**
 * The posture ring: one segment per Ledger row, in row order from twelve
 * o'clock, filled by the row's tone. Grey segments are hatched so they never
 * read as a colour state. Every segment is a button that opens its row.
 */
export default {
  name: 'AegisPostureRing',

  props: {
    /** ResolvedRow[] in map order. */
    rows:     { type: Array, required: true },
    counts:   { type: Object, required: true },
    selected: { type: String, default: null },
    /** Ids hidden by the page's filters; their segments fade. */
    dimmed:   { type: Array, default: () => [] },
    size:     { type: Number, default: 260 },
  },

  emits: ['open'],

  data() {
    seq++;

    return { copy: COPY, hatchId: `aegis-hatch-${ seq }` };
  },

  computed: {
    segments() {
      return ringSegments(this.rows.length, this.size, Math.round(this.size * 0.123), 2.5).map((s, i) => ({ ...s, r: this.rows[i] }));
    },
    others() {
      return ['info', 'warn', 'error', 'none']
        .filter((t) => this.counts[t])
        .map((t) => `${ this.counts[t] } ${ COPY.posture.toneName[t].toLowerCase() }`)
        .join(' · ');
    },
    /** Text scales with the ring; the two small lines only show when there is room. */
    k() {
      return this.size / 260;
    },
    roomy() {
      return this.size >= 220;
    },
    label() {
      return COPY.posture.ringLabel(this.counts.ok || 0, this.rows.length);
    },
  },

  methods: {
    short(id) {
      return id.replace(/^C/, '');
    },
    segLabel(r) {
      return COPY.posture.segment(r.row.id, r.row.risk, COPY.posture.toneName[r.tone]);
    },
  },
};
</script>

<template>
  <svg
    class="aegis-ring"
    :viewBox="`0 0 ${ size } ${ size }`"
    :width="size"
    :height="size"
    role="group"
    :aria-label="label"
    data-testid="aegis-ring"
  >
    <defs>
      <pattern
        :id="hatchId"
        width="5"
        height="5"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect
          width="5"
          height="5"
          class="aegis-hatch-bg"
        />
        <line
          x1="0"
          y1="0"
          x2="0"
          y2="5"
          class="aegis-hatch-line"
        />
      </pattern>
    </defs>
    <g
      v-for="s in segments"
      :key="s.r.row.id"
      class="aegis-seg"
      :class="[`aegis-seg-${ s.r.tone }`, { 'aegis-seg-selected': selected === s.r.row.id, 'aegis-seg-dim': dimmed.includes(s.r.row.id) }]"
      role="button"
      tabindex="0"
      :aria-label="segLabel(s.r)"
      :data-testid="`aegis-seg-${ s.r.row.id }`"
      :data-tone="s.r.tone"
      @click="$emit('open', s.r.row.id)"
      @keydown.enter.prevent="$emit('open', s.r.row.id)"
      @keydown.space.prevent="$emit('open', s.r.row.id)"
    >
      <title>{{ segLabel(s.r) }}</title>
      <path
        :d="s.d"
        :fill="s.r.tone === 'none' ? `url(#${ hatchId })` : null"
      />
      <text
        :x="s.label.x"
        :y="s.label.y"
        class="aegis-seg-id"
        text-anchor="middle"
        dominant-baseline="central"
      >{{ short(s.r.row.id) }}</text>
    </g>
    <text
      :x="size / 2"
      :y="roomy ? size / 2 - 16 : size / 2"
      :font-size="Math.round(46 * k)"
      class="aegis-ring-big"
      text-anchor="middle"
      dominant-baseline="central"
    >{{ counts.ok || 0 }}</text>
    <text
      v-if="roomy"
      :x="size / 2"
      :y="size / 2 + 26"
      class="aegis-ring-sub"
      text-anchor="middle"
    >{{ copy.posture.ringOf(rows.length) }}</text>
    <text
      v-if="roomy && others"
      :x="size / 2"
      :y="size / 2 + 44"
      class="aegis-ring-sub2"
      text-anchor="middle"
    >{{ others }}</text>
  </svg>
</template>

<style lang="scss" scoped>
.aegis-ring {
  display: block;
  max-width: 100%;
  height: auto;
  overflow: visible;
}

.aegis-seg {
  cursor: pointer;
  outline: none;

  path {
    stroke: var(--body-bg);
    stroke-width: 1;
    transition: opacity 120ms ease;
  }

  &:hover path, &:focus-visible path {
    stroke: var(--body-text);
    stroke-width: 2;
  }
}

.aegis-seg-ok path { fill: var(--success); }
.aegis-seg-info path {
  fill: var(--info-banner-bg, transparent);
  stroke: var(--info);
  stroke-width: 2;
}
.aegis-seg-warn path { fill: var(--warning); }
.aegis-seg-error path { fill: var(--error); }
.aegis-seg-none path {
  stroke: var(--muted);
  stroke-dasharray: 3 2;
}

.aegis-seg-selected path {
  stroke: var(--primary) !important;
  stroke-width: 3 !important;
}

.aegis-seg-dim path { opacity: 0.25; }

.aegis-hatch-bg { fill: var(--box-bg, var(--body-bg)); }
.aegis-hatch-line { stroke: var(--muted); stroke-width: 1.5; }

.aegis-seg-id {
  fill: var(--muted);
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 12px;
}

.aegis-seg-selected .aegis-seg-id {
  fill: var(--body-text);
  font-weight: 700;
}

.aegis-ring-big {
  fill: var(--body-text);
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-weight: 700;
}

.aegis-ring-sub {
  fill: var(--body-text);
  font-size: 14px;
}

.aegis-ring-sub2 {
  fill: var(--muted);
  font-size: 12px;
}
</style>
