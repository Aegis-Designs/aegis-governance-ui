<script>
import PostureRing from './PostureRing.vue';
import ToneGlyph from './ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { TONES } from '../utils/posture';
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

  components: { PostureRing, ToneGlyph },

  props: { resource: { type: Object, default: () => ({}) } },

  data() {
    return { copy: COPY, tones: TONES };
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
    go(id) {
      this.$router.push(this.rowRoute(id));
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
    <template v-else>
      <div class="aegis-card-top">
        <PostureRing
          :rows="rows"
          :counts="counts"
          :size="190"
          class="aegis-card-ring"
          @open="go"
        />
        <ul class="aegis-card-legend">
          <li
            v-for="t in tones"
            :key="t"
          >
            <ToneGlyph :tone="t" />
            <span>{{ copy.posture.toneName[t] }}</span>
            <strong>{{ counts[t] }}</strong>
          </li>
        </ul>
      </div>
      <ol class="aegis-dots">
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
            <ToneGlyph :tone="r.tone" />
            <span class="aegis-dot-id">{{ r.row.id }}</span>
          </router-link>
        </li>
      </ol>
    </template>
    <p class="aegis-card-counts">
      {{ copy.card.counts(counts.ok, counts.info, counts.warn, counts.error, counts.none) }}
    </p>
    <p class="aegis-card-sync">
      <span
        v-for="r in repos"
        :key="r.name"
      >{{ r.name }} @{{ r.commit ? r.commit.slice(0, 7) : copy.ledger.noRepo }}</span>
    </p>
    <router-link
      :to="ledgerRoute"
      class="aegis-card-open"
    >
      {{ copy.card.open }} ›
    </router-link>
  </div>
</template>

<style lang="scss" scoped>
.aegis-card { font-size: 14px; }

.aegis-card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  margin-bottom: 10px;
}

.aegis-card-ring { flex: none; }

.aegis-card-legend {
  flex: 1;
  min-width: 120px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 14px 1fr auto;
    gap: 8px;
    align-items: center;
    padding: 2px 0;
  }

  strong { font-family: 'Roboto Mono', Menlo, Consolas, monospace; }
}

.aegis-dots {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 4px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}

.aegis-dot-link {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 3px 0;
  border-radius: 3px;
  text-decoration: none;

  &:hover { background: var(--sortable-table-hover-bg, var(--box-bg)); }
}

.aegis-dot-id {
  color: var(--body-text);
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;
}

.aegis-card-counts, .aegis-card-sync {
  margin: 4px 0;
  font-size: 13px;
}

.aegis-card-sync {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: var(--muted);
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
}

.aegis-card-open { font-weight: 600; }
</style>
