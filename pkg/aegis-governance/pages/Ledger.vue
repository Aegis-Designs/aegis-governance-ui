<script>
import ControlCard from '../components/ControlCard.vue';
import FixBrief from '../components/FixBrief.vue';
import LayerMatrix from '../components/LayerMatrix.vue';
import PostureRing from '../components/PostureRing.vue';
import RowDrawer from '../components/RowDrawer.vue';
import SessionStrip from '../components/SessionStrip.vue';
import SyncPanel from '../components/SyncPanel.vue';
import ToneGlyph from '../components/ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { repoUrl, resolveAll, toneCounts } from '../utils/ledger';
import { bundlesReady, headerRepos } from '../utils/fleet';
import { controlsFor, listFor, observeTypes, typeState } from '../utils/source';
import { auditByPolicy, auditTotals } from '../utils/audit';
import {
  filtersFromQuery, filtersToQuery, groupOf, isFiltered, LAYERS, matches, neighbours, NO_FILTERS, TONES
} from '../utils/posture';
import { buildBrief } from '../utils/remedy';
import { DRIFT_TYPES, EXTRA_TYPES, STORE, TYPES } from '../types';

const TYPING = /^(INPUT|TEXTAREA|SELECT)$/;

/**
 * AI Governance > Ledger. One row per control from the control map (read from a
 * ConfigMap the cluster carries), each with the live state of the objects
 * behind it and the commit Fleet synced.
 *
 * Layout (0.2.0): a posture ring and tone filters on the left, the controls as
 * cards (or the layer matrix) on the right, and the row drawer over the page.
 * Filters, the view and the open row live in the URL query, so a link or a
 * reload lands on the same screen. Esc always goes back one step.
 */
export default {
  name: 'AegisLedger',

  components: {
    ControlCard, FixBrief, LayerMatrix, PostureRing, RowDrawer, SessionStrip, SyncPanel, ToneGlyph
  },

  data() {
    return {
      copy:       COPY,
      tones:      TONES,
      layers:     LAYERS,
      expanded:   [],
      activeChip: null,
      cursor:     null,
      drawerTab:  null,
    };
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
    query() {
      return this.$route?.query || {};
    },
    filters() {
      return filtersFromQuery(this.query);
    },
    filtered() {
      return isFiltered(this.filters);
    },
    view() {
      return this.query.view === 'matrix' ? 'matrix' : 'cards';
    },
    visible() {
      return this.rows.filter((r) => matches(r, this.filters));
    },
    visibleIds() {
      return this.visible.map((r) => r.row.id);
    },
    dimmed() {
      return this.filtered ? this.rows.map((r) => r.row.id).filter((id) => !this.visibleIds.includes(id)) : [];
    },
    groups() {
      return [
        {
          key: 'owasp', title: COPY.layout.owasp, rows: this.visible.filter((r) => groupOf(r.row.risk) === 'owasp')
        },
        {
          key: 'platform', title: COPY.layout.platform, rows: this.visible.filter((r) => groupOf(r.row.risk) === 'platform')
        },
      ].filter((g) => g.rows.length);
    },
    selectedId() {
      return this.query.row || null;
    },
    selected() {
      return this.rows.find((r) => r.row.id === this.selectedId) || null;
    },
    fixRow() {
      return this.rows.find((r) => r.row.id === this.query.fix) || null;
    },
    brief() {
      return this.fixRow ? buildBrief(this.fixRow.row, this.controls) : null;
    },
    near() {
      // Step through every row, not only the filtered ones, so the drawer never strands you.
      return neighbours(this.rows.map((r) => r.row.id), this.selectedId);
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
    window.addEventListener('keydown', this.onKey);
  },

  beforeUnmount() {
    window.removeEventListener('keydown', this.onKey);
  },

  methods: {
    setQuery(patch) {
      const query = { ...this.query, ...patch };

      Object.keys(query).forEach((k) => {
        if (query[k] === undefined || query[k] === null || query[k] === '') {
          delete query[k];
        }
      });
      this.$router.replace({ query });
    },
    setFilters(f) {
      this.setQuery(filtersToQuery({ ...this.filters, ...f }));
    },
    toggleTone(t) {
      const tones = this.filters.tones.includes(t) ? this.filters.tones.filter((x) => x !== t) : [...this.filters.tones, t];

      this.setFilters({ tones });
    },
    toggleLayer(l) {
      this.setFilters({ layer: this.filters.layer === l ? null : l });
    },
    clearFilters() {
      this.setFilters({ ...NO_FILTERS });
    },
    setView(v) {
      this.setQuery({ view: v === 'matrix' ? 'matrix' : undefined });
    },
    open(id, tab = null) {
      this.cursor = id;
      this.drawerTab = tab;
      this.setQuery({ row: id });
    },
    openFix(id) {
      this.cursor = id;
      this.setQuery({ fix: id });
    },
    closeFix() {
      const id = this.query.fix;

      this.setQuery({ fix: undefined });
      this.$nextTick(() => {
        if (!this.selected) {
          this.focusCard(id);
        }
      });
    },
    close() {
      const id = this.selectedId;

      this.setQuery({ row: undefined });
      this.$nextTick(() => this.focusCard(id));
    },
    isOpen(id) {
      return this.expanded.includes(id);
    },
    toggle(id) {
      this.cursor = id;
      if (this.isOpen(id)) {
        this.expanded = this.expanded.filter((x) => x !== id);
        if (this.activeChip && this.rows.find((r) => r.row.id === id)?.objects.some((o) => this.chipKey(o) === this.activeChip)) {
          this.activeChip = null;
        }
      } else {
        this.expanded = [...this.expanded, id];
      }
    },
    chipKey(o) {
      return `${ o.ref.type }/${ o.ref.namespace || '' }/${ o.ref.name }`;
    },
    fromRing(id) {
      if (this.view !== 'cards') {
        this.open(id);

        return;
      }
      if (!this.visibleIds.includes(id)) {
        this.clearFilters();
      }
      if (!this.isOpen(id)) {
        this.expanded = [...this.expanded, id];
      }
      this.cursor = id;
      this.$nextTick(() => this.focusCard(id, true));
    },
    fromMatrix(id) {
      this.open(id, 'objects');
    },
    cardRef(id) {
      const r = this.$refs[`card-${ id }`];

      return Array.isArray(r) ? r[0] : r;
    },
    focusCard(id, scroll = false) {
      const c = id && this.cardRef(id);

      if (c) {
        c.focusHead();
        if (scroll) {
          c.$el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        }
      }
    },
    move(step) {
      const ids = this.visibleIds;

      if (!ids.length) {
        return;
      }
      const i = ids.indexOf(this.cursor);
      const next = ids[i < 0 ? 0 : Math.max(0, Math.min(ids.length - 1, i + step))];

      this.cursor = next;
      this.$nextTick(() => this.focusCard(next, true));
    },
    /** Esc closes the innermost open thing first: the drawer before chip facts, and filters last. */
    back() {
      if (this.brief) {
        this.closeFix();
      } else if (this.selected) {
        this.close();
      } else if (this.activeChip) {
        this.activeChip = null;
      } else if (this.cursor && this.isOpen(this.cursor)) {
        this.toggle(this.cursor);
      } else if (this.expanded.length) {
        this.expanded = [];
      } else if (this.filtered) {
        this.clearFilters();
      } else {
        return false;
      }

      return true;
    },
    onKey(e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const typing = TYPING.test(e.target?.tagName || '') || e.target?.isContentEditable;

      if (e.key === 'Escape') {
        if (typing && e.target?.value) {
          return;
        }
        if (this.back()) {
          e.preventDefault();
        }

        return;
      }
      if (typing) {
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        this.$refs.search?.focus?.();
      } else if (this.selected && (e.key === 'j' || e.key === 'k')) {
        const id = e.key === 'j' ? this.near.next : this.near.prev;

        if (id) {
          this.open(id, this.drawerTab);
        }
      } else if (!this.selected && this.view === 'cards' && (e.key === 'j' || e.key === 'ArrowDown')) {
        e.preventDefault();
        this.move(1);
      } else if (!this.selected && this.view === 'cards' && (e.key === 'k' || e.key === 'ArrowUp')) {
        e.preventDefault();
        this.move(-1);
      } else if (!this.selected && e.key === 'o' && this.cursor) {
        this.open(this.cursor);
      }
    },
  },
};
</script>

<template>
  <div class="aegis-ledger">
    <header class="aegis-ledger-head">
      <div>
        <div class="aegis-crumb">
          {{ copy.ledger.product }}
        </div>
        <h1 class="m-0">
          {{ copy.ledger.title }}
        </h1>
      </div>
      <div
        v-if="controls"
        class="aegis-ledger-src"
      >
        <span>{{ copy.ledger.mapFrom(controls.source.path, pin.slice(0, 7)) }}</span>
        <span
          class="text-muted aegis-keys"
          data-testid="aegis-keys"
        >{{ copy.layout.keys }}</span>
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

    <div
      v-else
      class="aegis-ledger-body"
    >
      <aside class="aegis-side">
        <section class="aegis-box aegis-posture">
          <PostureRing
            :size="280"
            :rows="rows"
            :counts="counts"
            :selected="selectedId || cursor"
            :dimmed="dimmed"
            @open="fromRing"
          />
          <ul
            class="aegis-legend"
            :aria-label="copy.ledger.legend"
          >
            <li
              v-for="t in tones"
              :key="t"
            >
              <button
                type="button"
                class="aegis-tone-filter"
                :class="{ on: filters.tones.includes(t) }"
                :aria-pressed="String(filters.tones.includes(t))"
                :aria-label="copy.posture.filterTone(copy.posture.toneName[t], copy.posture.toneMeaning[t], counts[t])"
                :data-testid="`aegis-tone-${ t }`"
                @click="toggleTone(t)"
              >
                <ToneGlyph :tone="t" />
                <span class="aegis-tone-text"><strong>{{ copy.posture.toneName[t] }}:</strong> {{ copy.posture.toneMeaning[t] }}.</span>
                <span class="aegis-tone-n">{{ counts[t] }}</span>
              </button>
            </li>
          </ul>
        </section>

        <SyncPanel
          class="aegis-box"
          :repos="repos"
          :bundles="bundles"
          :audit="audit"
        />
      </aside>

      <main class="aegis-main">
        <div
          class="aegis-toolbar"
          role="toolbar"
        >
          <div
            class="aegis-views"
            role="group"
            :aria-label="copy.layout.views"
          >
            <button
              type="button"
              class="aegis-seg-btn"
              :class="{ on: view === 'cards' }"
              :aria-pressed="String(view === 'cards')"
              data-testid="aegis-view-cards"
              @click="setView('cards')"
            >
              {{ copy.layout.viewCards }}
            </button>
            <button
              type="button"
              class="aegis-seg-btn"
              :class="{ on: view === 'matrix' }"
              :aria-pressed="String(view === 'matrix')"
              data-testid="aegis-view-matrix"
              @click="setView('matrix')"
            >
              {{ copy.layout.viewMatrix }}
            </button>
          </div>
          <input
            ref="search"
            class="aegis-search"
            type="search"
            :value="filters.q"
            :placeholder="copy.layout.search"
            :aria-label="copy.layout.search"
            data-testid="aegis-search"
            @input="setFilters({ q: $event.target.value })"
          >
          <button
            type="button"
            class="aegis-seg-btn"
            :class="{ on: filters.gap }"
            :aria-pressed="String(filters.gap)"
            data-testid="aegis-filter-gap"
            @click="setFilters({ gap: !filters.gap })"
          >
            {{ copy.layout.hasGap }}
          </button>
          <span class="aegis-count">{{ copy.layout.showing(visible.length, rows.length) }}</span>
          <button
            v-if="filtered"
            type="button"
            class="btn btn-sm role-tertiary"
            data-testid="aegis-clear"
            @click="clearFilters"
          >
            {{ copy.layout.clear }}
          </button>
        </div>
        <div
          class="aegis-layer-filters"
          role="group"
        >
          <button
            v-for="l in layers"
            :key="l"
            type="button"
            class="aegis-seg-btn aegis-seg-sm"
            :class="{ on: filters.layer === l }"
            :aria-pressed="String(filters.layer === l)"
            :data-testid="`aegis-layer-${ l }`"
            @click="toggleLayer(l)"
          >
            {{ copy.layers[l] }}
          </button>
        </div>

        <p
          v-if="!visible.length && rows.length"
          class="text-muted aegis-nomatch"
          data-testid="aegis-nomatch"
        >
          {{ copy.layout.noMatch }}
        </p>

        <LayerMatrix
          v-if="view === 'matrix'"
          :rows="visible"
          :selected="selectedId"
          @open="fromMatrix"
        />
        <template v-else>
          <section
            v-for="g in groups"
            :key="g.key"
            class="aegis-group"
          >
            <h2 class="aegis-group-title">
              {{ g.title }} <span class="text-muted">{{ copy.layout.range(g.rows[0].row.id, g.rows[g.rows.length - 1].row.id) }}</span>
            </h2>
            <ControlCard
              v-for="r in g.rows"
              :key="r.row.id"
              :ref="`card-${ r.row.id }`"
              :resolved="r"
              :expanded="isOpen(r.row.id)"
              :current="cursor === r.row.id"
              :selected="selectedId === r.row.id"
              :active-chip="activeChip"
              @toggle="toggle(r.row.id)"
              @details="open(r.row.id)"
              @chip="activeChip = $event"
              @fix="openFix(r.row.id)"
            />
          </section>
        </template>

        <SessionStrip />
      </main>
    </div>

    <RowDrawer
      v-if="selected"
      :resolved="selected"
      :commit="pin"
      :repo-url="sourceUrl"
      :audit="auditMap"
      :prev="near.prev"
      :next="near.next"
      :initial-tab="drawerTab"
      @close="close"
      @go="open($event, drawerTab)"
      @fix="openFix(selectedId)"
    />

    <FixBrief
      v-if="brief"
      :brief="brief"
      :repo-url="sourceUrl"
      @close="closeFix"
    />
  </div>
</template>

<style lang="scss" scoped>
.aegis-ledger {
  padding-bottom: 40px;
  font-size: 14px;
}

.aegis-ledger-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.aegis-crumb {
  color: var(--muted);
  font-size: 14px;
}

.aegis-ledger-src {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;
}

.aegis-keys {
  font-family: Lato, 'Helvetica Neue', Arial, sans-serif;
  font-size: 13px;
}

.aegis-banner { margin: 8px 0; }

.aegis-ledger-body {
  display: grid;
  grid-template-columns: minmax(280px, 320px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.aegis-side {
  position: sticky;
  top: 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.aegis-box {
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--box-bg, var(--body-bg));
}

.aegis-posture {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.aegis-legend {
  width: 100%;
  margin: 12px 0 0;
  padding: 12px 0 0;
  border-top: 1px solid var(--border);
  list-style: none;
}

.aegis-tone-filter {
  display: grid;
  grid-template-columns: 14px 1fr auto;
  gap: 8px;
  align-items: center;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: none;
  color: var(--body-text);
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover { background: var(--body-bg); }
  &.on { border-color: var(--primary); background: var(--body-bg); }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
}

.aegis-tone-text { font-size: 14px; line-height: 1.3; }

.aegis-tone-n {
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 15px;
  font-weight: 700;
}

.aegis-main {
  min-width: 0;
  container: aegis-list / inline-size;
}

.aegis-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.aegis-views { display: inline-flex; }

.aegis-views .aegis-seg-btn {
  border-radius: 0;

  &:first-child { border-radius: 4px 0 0 4px; }
  &:last-child { border-radius: 0 4px 4px 0; margin-left: -1px; }
}

.aegis-seg-btn {
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--body-bg);
  color: var(--body-text);
  font: inherit;
  font-size: 14px;
  cursor: pointer;

  &:hover { background: var(--sortable-table-hover-bg, var(--box-bg)); }

  &.on {
    position: relative;
    z-index: 1;
    border-color: var(--primary);
    box-shadow: inset 0 -2px 0 var(--primary);
    font-weight: 700;
  }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
}

.aegis-seg-sm {
  min-height: 28px;
  padding: 2px 10px;
  font-size: 13px;
}

.aegis-search {
  flex: 1 1 220px;
  max-width: 340px;
  min-height: 32px;
  padding: 4px 10px;
  font-size: 14px;
}

.aegis-count {
  margin-left: auto;
  color: var(--muted);
}

.aegis-layer-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}

.aegis-nomatch { margin: 16px 0; }

.aegis-group + .aegis-group { margin-top: 22px; }

.aegis-group-title {
  margin: 0 0 10px;
  font-size: 17px;

  .text-muted {
    margin-left: 6px;
    font-family: 'Roboto Mono', Menlo, Consolas, monospace;
    font-size: 13px;
    font-weight: 400;
  }
}

@media (max-width: 1000px) {
  .aegis-ledger-body { grid-template-columns: 1fr; }
  .aegis-side { position: static; }
}
</style>
