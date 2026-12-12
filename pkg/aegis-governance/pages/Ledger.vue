<script>
import InForceChip from '../components/InForceChip.vue';
import RowDrawer from '../components/RowDrawer.vue';
import SessionStrip from '../components/SessionStrip.vue';
import { COPY } from '../utils/copy';
import { repoUrl, resolveAll, toneCounts } from '../utils/ledger';
import { bundlesReady, headerRepos } from '../utils/fleet';
import { controlsFor, listFor, observeTypes, typeState } from '../utils/source';
import { auditByPolicy, auditTotals } from '../utils/audit';
import { DRIFT_TYPES, EXTRA_TYPES, STORE, TYPES } from '../types';

/**
 * AI Governance > Ledger. One row per control from the
 * control map (read from a ConfigMap the cluster carries), each with the live state of
 * the objects behind it and the commit Fleet synced.
 */
export default {
  name: 'AegisLedger',

  components: {
    InForceChip, RowDrawer, SessionStrip
  },

  data() {
    return { copy: COPY };
  },

  computed: {
    clusterId() {
      return this.$route?.params?.cluster;
    },
    fixtureMode() {
      return this.$store.getters[`${ STORE }/isFixtureMode`];
    },
    notLocal() {
      return !this.fixtureMode && this.clusterId && this.clusterId !== 'local';
    },
    rows() {
      return this.controls ? resolveAll(this.controls, (t) => listFor(this.$store, t), (t) => typeState(this.$store, t)) : [];
    },
    counts() {
      return toneCounts(this.rows);
    },
    repos() {
      return headerRepos(listFor(this.$store, TYPES.GIT_REPO) || []);
    },
    bundles() {
      return bundlesReady(listFor(this.$store, TYPES.BUNDLE) || []);
    },
    auditMap() {
      return typeState(this.$store, TYPES.REPORT) === 'ready' ? auditByPolicy(listFor(this.$store, TYPES.REPORT)) : null;
    },
    audit() {
      return typeState(this.$store, TYPES.REPORT) === 'ready' ? auditTotals(listFor(this.$store, TYPES.REPORT)) : null;
    },
    selectedId() {
      return this.$route?.query?.row || null;
    },
    selected() {
      return this.rows.find((r) => r.row.id === this.selectedId) || null;
    },
    mapStatus() {
      return controlsFor(this.$store);
    },
    controls() {
      return this.mapStatus.doc;
    },
    pin() {
      return this.controls?.source?.commit || '';
    },
    sourceUrl() {
      return repoUrl(this.controls);
    },
  },

  mounted() {
    const types = [...new Set([...EXTRA_TYPES, TYPES.GIT_REPO, TYPES.BUNDLE, TYPES.BUNDLE_DEPLOY])];

    // Watchers first, synchronously, so Vue stops them when the page unmounts.
    observeTypes(this, [...new Set([...DRIFT_TYPES, TYPES.GIT_REPO, TYPES.BUNDLE_DEPLOY])]);
    this.$store.dispatch(`${ STORE }/prefetch`, {
      types, allowFixtureSwitch: true, controls: true
    });
  },

  methods: {
    open(id) {
      this.$router.replace({ query: { ...this.$route.query, row: id } });
    },
    close() {
      const query = { ...this.$route.query };

      delete query.row;
      this.$router.replace({ query });
    },
    short(sha) {
      return sha ? sha.slice(0, 7) : COPY.ledger.noRepo;
    },
    chipLabel(o) {
      return o.derived ? (o.ref.namespace || o.ref.name) : o.ref.name;
    },
  },
};
</script>

<template>
  <div class="aegis-ledger">
    <header class="aegis-ledger-head">
      <h1 class="m-0">
        {{ copy.ledger.product }} &gt; {{ copy.ledger.title }}
      </h1>
      <div class="aegis-ledger-sync">
        <span class="text-muted">{{ copy.ledger.synced }}:</span>
        <span
          v-for="r in repos"
          :key="r.name"
          class="aegis-repo"
          :class="r.ready === true ? 'ok' : r.ready === false ? 'warn' : 'none'"
          :data-testid="`aegis-repo-${ r.name }`"
        >{{ r.name }} @{{ short(r.commit) }}</span>
        <span class="aegis-bundles">{{ copy.ledger.bundlesReady(bundles.ready, bundles.total) }}</span>
        <span
          v-if="audit"
          class="aegis-audit"
          data-testid="aegis-audit"
        >{{ copy.audit.header(audit.fail, audit.pass, audit.reports) }}</span>
      </div>
    </header>

    <div
      v-if="fixtureMode"
      class="banner warning aegis-banner"
      data-testid="aegis-fixture-banner"
    >
      {{ copy.ledger.fixtureBanner }}
    </div>
    <div
      v-if="notLocal"
      class="banner info aegis-banner"
    >
      {{ copy.ledger.notLocal }}
    </div>

    <div
      v-if="!controls"
      class="banner warning aegis-banner"
      data-testid="aegis-nomap"
    >
      {{ copy.map.status(mapStatus.state) }}
    </div>
    <p
      v-else
      class="text-muted aegis-sub"
    >
      {{ copy.ledger.mapFrom(controls.source.path, pin.slice(0, 7)) }}.
      {{ copy.card.counts(counts.ok, counts.info, counts.warn, counts.error, counts.none) }}.
    </p>

    <table
      class="aegis-ledger-table"
      data-testid="aegis-ledger-table"
    >
      <thead>
        <tr>
          <th scope="col">
            {{ copy.ledger.colRow }}
          </th>
          <th scope="col">
            {{ copy.ledger.colRisk }}
          </th>
          <th scope="col">
            {{ copy.ledger.colControls }}
          </th>
          <th scope="col">
            {{ copy.ledger.colBeat }}
          </th>
          <th scope="col">
            {{ copy.ledger.colGap }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in rows"
          :key="r.row.id"
          :class="[`aegis-row-${ r.tone }`, { selected: selectedId === r.row.id }]"
          :data-testid="`aegis-row-${ r.row.id }`"
          tabindex="0"
          @click="open(r.row.id)"
          @keydown.enter="open(r.row.id)"
        >
          <td class="aegis-id">
            <span
              class="aegis-row-dot"
              :class="`tone-${ r.tone }`"
              aria-hidden="true"
            />
            {{ r.row.id }}
          </td>
          <td>
            <div class="aegis-risk">
              {{ r.row.risk }}
            </div>
            <div
              v-if="r.row.id2025 && r.row.id2025 !== 'n/a'"
              class="text-muted aegis-small"
            >
              2025: {{ r.row.id2025 }}
            </div>
          </td>
          <td class="aegis-controls">
            <span
              v-if="r.row.noClusterControl"
              class="text-muted"
            >{{ copy.row.noClusterControl }}</span>
            <span
              v-else-if="!r.objects.length"
              class="text-muted"
            >{{ copy.row.noObjects }}</span>
            <InForceChip
              v-for="o in r.objects"
              :key="`${ o.ref.type }/${ o.ref.namespace }/${ o.ref.name }`"
              :chip="o.chip"
              :label="chipLabel(o)"
              no-popover
            />
          </td>
          <td class="aegis-small">
            {{ r.row.beat }}
          </td>
          <td class="aegis-small aegis-gap">
            {{ r.row.gap }}
          </td>
        </tr>
      </tbody>
    </table>
    <p class="text-muted aegis-small mt-10">
      {{ copy.ledger.legend }}
    </p>

    <SessionStrip />

    <RowDrawer
      v-if="selected"
      :resolved="selected"
      :commit="pin"
      :repo-url="sourceUrl"
      :audit="auditMap"
      @close="close"
    />
  </div>
</template>

<style lang="scss" scoped>
.aegis-ledger {
  padding-bottom: 40px;
}

.aegis-ledger-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.aegis-ledger-sync {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-family: monospace;
}

.aegis-repo.warn { color: var(--warning); }
.aegis-repo.none { color: var(--muted); }

.aegis-banner {
  margin: 8px 0;
}

.aegis-sub {
  margin: 6px 0 12px;
}

.aegis-ledger-table {
  width: 100%;
  border-collapse: collapse;

  th, td {
    padding: 6px 8px;
    border-bottom: 1px solid var(--border);
    text-align: left;
    vertical-align: top;
  }

  tbody tr {
    cursor: pointer;

    &:hover, &.selected, &:focus-visible {
      background: var(--sortable-table-hover-bg, var(--accent-btn));
      outline: none;
    }
  }
}

.aegis-id {
  white-space: nowrap;
  font-family: monospace;
  font-weight: 600;
}

.aegis-row-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 6px;
  border-radius: 50%;

  &.tone-ok { background: var(--success); }
  &.tone-info { background: var(--info); }
  &.tone-warn { background: var(--warning); }
  &.tone-error { background: var(--error); }
  &.tone-none { background: var(--disabled-bg, #bbb); }
}

.aegis-risk {
  font-weight: 600;
}

.aegis-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.aegis-small {
  font-size: 12px;
}

.aegis-gap {
  max-width: 280px;
}
</style>
