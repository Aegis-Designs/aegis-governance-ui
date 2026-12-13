<script>
import AgRoot from './AgRoot.vue';
import MostPressing from './MostPressing.vue';
import { COPY } from '../utils/copy';
import { arcPath } from '../utils/posture';
import { resolveAll } from '../utils/ledger';
import { plainName } from '../utils/plain';
import { mostPressing, rowStatus, STATUS_TONE } from '../utils/rank';
import { controlsFor, listFor, typeState } from '../utils/source';
import {
  CONTROLS_PAGE, EXTRA_TYPES, PRODUCT, STORE, TYPES
} from '../types';

const LIVE = { live: true };
const SIZE = 132;
const THICK = 12;
const GAP = 3;

/**
 * The local cluster's dashboard card: a ring with one segment per control,
 * coloured by its status, "12 of 16 in force" in the middle, the most pressing
 * line under it, and one link. It always reads the live cluster, never sample
 * data, and a segment is grey when nothing could be read: it never turns
 * green on missing data.
 */
export default {
  name: 'AegisDashboardCard',

  components: { AgRoot, MostPressing },

  props: { resource: { type: Object, default: () => ({}) } },

  data() {
    return { copy: COPY, size: SIZE };
  },

  computed: {
    rows() {
      const { doc } = controlsFor(this.$store, LIVE);

      return doc ? resolveAll(doc, (t) => listFor(this.$store, t, LIVE), (t) => typeState(this.$store, t, LIVE)) : [];
    },
    mapState() {
      return controlsFor(this.$store, LIVE).state;
    },
    inForce() {
      return this.rows.filter((r) => rowStatus(r) === 'inforce').length;
    },
    pressing() {
      return mostPressing(this.rows);
    },
    segments() {
      const n = this.rows.length;
      const c = SIZE / 2;
      const step = 360 / Math.max(1, n);

      return this.rows.map((r, i) => ({
        id:   r.row.id,
        tone: STATUS_TONE[rowStatus(r)],
        d:    arcPath(c, c, c - 2, c - 2 - THICK, i * step + GAP / 2, (i + 1) * step - GAP / 2),
        tip:  `${ r.row.id } ${ plainName(r.row.risk) }: ${ COPY.status.word[rowStatus(r)] }`,
      }));
    },
    route() {
      return {
        name:   `c-cluster-${ PRODUCT }-${ CONTROLS_PAGE }`,
        params: { cluster: this.$route?.params?.cluster, product: PRODUCT },
      };
    },
  },

  mounted() {
    this.$store.dispatch(`${ STORE }/prefetch`, {
      types: [...EXTRA_TYPES, TYPES.GIT_REPO], live: true, controls: true
    });
  },
};
</script>

<template>
  <AgRoot>
    <div
      class="ag-card"
      data-testid="aegis-card"
    >
      <p
        v-if="!rows.length"
        class="ag-empty"
        data-testid="aegis-card-nomap"
      >
        {{ copy.map.status(mapState) }}
      </p>
      <template v-else>
        <div class="ag-card-top">
          <svg
            class="ag-ring"
            :width="size"
            :height="size"
            :viewBox="`0 0 ${ size } ${ size }`"
            role="img"
            :aria-label="copy.card.ring(inForce, rows.length)"
            data-testid="ag-ring"
          >
            <path
              v-for="s in segments"
              :key="s.id"
              :d="s.d"
              class="ag-seg"
              :class="`ag-seg-${ s.tone }`"
              :data-testid="`ag-seg-${ s.id }`"
              :data-tone="s.tone"
            >
              <title>{{ s.tip }}</title>
            </path>
            <text
              :x="size / 2"
              :y="size / 2 - 2"
              text-anchor="middle"
              class="ag-ring-n"
              data-testid="ag-ring-center"
            >{{ copy.card.center(inForce, rows.length) }}</text>
            <text
              :x="size / 2"
              :y="size / 2 + 16"
              text-anchor="middle"
              class="ag-ring-word"
            >{{ copy.card.centerWord }}</text>
          </svg>
          <MostPressing
            class="ag-card-pressing"
            :pressing="pressing"
            :actions="false"
          />
        </div>
        <router-link
          :to="route"
          class="ag-card-open"
          data-testid="ag-card-open"
        >
          {{ copy.card.open }} ›
        </router-link>
      </template>
    </div>
  </AgRoot>
</template>

<style lang="scss" scoped>
.ag-card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}

.ag-ring { flex: none; }

.ag-seg { fill: var(--ag-none); }
.ag-seg-ok { fill: var(--ag-ok); }
.ag-seg-info { fill: var(--ag-info); }
.ag-seg-warn { fill: var(--ag-warn); }
.ag-seg-error { fill: var(--ag-bad); }

// No data: an outline, never a fill.
.ag-seg-none {
  fill: transparent;
  stroke: var(--ag-none);
  stroke-dasharray: 2 2;
}

.ag-ring-n {
  fill: var(--ag-ink);
  font-size: 20px;
  font-weight: 600;
}

.ag-ring-word {
  fill: var(--ag-muted);
  font-size: 12px;
}

.ag-card-pressing {
  flex: 1;
  min-width: 180px;
  min-height: 0;
  padding: 0;
  border: 0;
}

.ag-card-open {
  display: inline-block;
  margin-top: 12px;
  font-weight: 600;
}
</style>
