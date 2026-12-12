<script>
import { COPY } from '../utils/copy';
import { resolveAll, toneCounts } from '../utils/ledger';
import { headerRepos } from '../utils/fleet';
import { controlsFor, listFor, typeState } from '../utils/source';
import {
  EXTRA_TYPES, LEDGER_PAGE, PRODUCT, STORE, TYPES
} from '../types';

const LIVE = { live: true };

/**
 * Cluster dashboard card: one dot per Ledger row and the synced commits. A dot
 * is grey when an object is missing or a type is not found; it never turns
 * green on missing data. It always reads the live cluster store, never fixtures.
 */
export default {
  name: 'AegisDashboardCard',

  props: { resource: { type: Object, default: () => ({}) } },

  data() {
    return { copy: COPY };
  },

  computed: {
    rows() {
      const { doc } = controlsFor(this.$store, LIVE);

      return doc ? resolveAll(doc, (t) => listFor(this.$store, t, LIVE), (t) => typeState(this.$store, t, LIVE)) : [];
    },
    mapState() {
      return controlsFor(this.$store, LIVE).state;
    },
    counts() {
      return toneCounts(this.rows);
    },
    repos() {
      return headerRepos(listFor(this.$store, TYPES.GIT_REPO, LIVE) || []);
    },
    ledgerRoute() {
      return {
        name:   `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`,
        params: { cluster: this.$route?.params?.cluster, product: PRODUCT },
      };
    },
  },

  mounted() {
    this.$store.dispatch(`${ STORE }/prefetch`, {
      types: [...EXTRA_TYPES, TYPES.GIT_REPO], live: true, controls: true
    });
  },

  methods: {
    rowRoute(id) {
      return { ...this.ledgerRoute, query: { row: id } };
    },
  },
};
</script>

<template>
  <div
    class="aegis-card"
    data-testid="aegis-card"
  >
    <p
      v-if="!rows.length"
      class="text-muted"
      data-testid="aegis-card-nomap"
    >
      {{ copy.map.status(mapState) }}
    </p>
    <ol
      v-else
      class="aegis-dots"
    >
      <li
        v-for="r in rows"
        :key="r.row.id"
      >
        <router-link
          :to="rowRoute(r.row.id)"
          class="aegis-dot-link"
          :title="`${ r.row.id } ${ r.row.risk }`"
          :data-testid="`aegis-dot-${ r.row.id }`"
          :data-tone="r.tone"
        >
          <span
            class="aegis-card-dot"
            :class="`tone-${ r.tone }`"
            aria-hidden="true"
          />
          <span class="aegis-dot-id">{{ r.row.id }}</span>
        </router-link>
      </li>
    </ol>
    <p class="aegis-card-counts">
      {{ copy.card.counts(counts.ok, counts.info, counts.warn, counts.error, counts.none) }}
    </p>
    <p class="aegis-card-sync">
      <span
        v-for="r in repos"
        :key="r.name"
      >{{ r.name }} @{{ r.commit ? r.commit.slice(0, 7) : copy.ledger.noRepo }}</span>
    </p>
    <router-link :to="ledgerRoute">
      {{ copy.card.open }}
    </router-link>
  </div>
</template>

<style lang="scss" scoped>
.aegis-dots {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 6px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}

.aegis-dot-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-decoration: none;
}

.aegis-card-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;

  &.tone-ok { background: var(--success); }
  &.tone-info { background: var(--info); }
  &.tone-warn { background: var(--warning); }
  &.tone-error { background: var(--error); }
  &.tone-none { background: var(--disabled-bg, #bbb); }
}

.aegis-dot-id {
  font-family: monospace;
  font-size: 11px;
  color: var(--body-text);
}

.aegis-card-counts, .aegis-card-sync {
  margin: 4px 0;
  font-size: 12px;
}

.aegis-card-sync {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-family: monospace;
}
</style>
