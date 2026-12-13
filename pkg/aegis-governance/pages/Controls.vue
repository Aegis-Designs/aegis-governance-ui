<script>
import AgRoot from '../components/AgRoot.vue';
import ControlPeek from '../components/ControlPeek.vue';
import DriftLine from '../components/DriftLine.vue';
import EmptyRow from '../components/EmptyRow.vue';
import MostPressing from '../components/MostPressing.vue';
import PageBar from '../components/PageBar.vue';
import PeekPanel from '../components/PeekPanel.vue';
import StatusDot from '../components/StatusDot.vue';
import StatusFilter from '../components/StatusFilter.vue';
import TriageList from '../components/TriageList.vue';
import { absDate, age, COPY } from '../utils/copy';
import { repoUrl, resolveAll, typesIn } from '../utils/ledger';
import { controlsFor, listFor, observeTypes, typeState } from '../utils/source';
import { auditByPolicy } from '../utils/audit';
import { commitFor } from '../utils/fleet';
import { plainName } from '../utils/plain';
import {
  filterFromQuery, filterToQuery, groupCounts, groupRows, matchesFilter, mostPressing, sortForTriage
} from '../utils/rank';
import { listenKeys } from '../utils/hotkeys';
import {
  CONTROLS_PAGE, DRIFT_TYPES, EXTRA_TYPES, LOCAL_CLUSTER, PRODUCT, STORE, TYPES
} from '../types';

/** The peek is a column beside the list from this page width up, a dialog sheet below it. */
export const WIDE_PX = 1000;

/**
 * AI Governance > Controls (0.5.0). One page that answers one question: is
 * anything wrong, and is each AI risk covered? Top to bottom: the page bar
 * with how fresh the reading is, the most pressing thing in one sentence, one
 * filter line, one line on what changed since the page opened, the controls
 * grouped worst first, the peek for one control, and a health line.
 *
 * The open control is the path (controls/C04); filters live in the query
 * (?status=, ?q=). The old ledger path is an alias, and ?row= and ?fix= links
 * are redirected by the route (routing/routes.ts).
 */
export default {
  name: 'AegisControls',

  components: {
    AgRoot, ControlPeek, DriftLine, EmptyRow, MostPressing, PageBar, PeekPanel, StatusDot, StatusFilter, TriageList
  },

  data() {
    return {
      copy:     COPY,
      cursor:   null,
      now:      Date.now(),
      readAt:   Date.now(),
      width:    0,
      measured: false,
      unbind:   null,
      timer:    null,
      observer: null,
    };
  },

  computed: {
    clusterId() {
      return this.$route?.params?.cluster;
    },
    sample() {
      return !!this.$store.getters[`${ STORE }/isFixtureMode`];
    },
    notLocal() {
      return !this.sample && !!this.clusterId && this.clusterId !== LOCAL_CLUSTER;
    },
    mapStatus() {
      return controlsFor(this.$store);
    },
    controls() {
      return this.mapStatus.doc;
    },
    rows() {
      return this.controls ? resolveAll(this.controls, (t) => listFor(this.$store, t), (t) => typeState(this.$store, t)) : [];
    },
    signature() {
      return this.rows.map((r) => `${ r.row.id }:${ r.tone }:${ r.objects.map((o) => o.chip.tone).join('') }`).join('|');
    },
    query() {
      return this.$route?.query || {};
    },
    filter() {
      return filterFromQuery(this.query);
    },
    visible() {
      return this.rows.filter((r) => matchesFilter(r, this.filter, plainName(r.row.risk)));
    },
    groups() {
      return groupRows(this.visible);
    },
    order() {
      return this.groups.flatMap((g) => g.rows.map((r) => r.row.id));
    },
    allOrder() {
      return sortForTriage(this.rows).map((r) => r.row.id);
    },
    counts() {
      return groupCounts(this.rows);
    },
    pressing() {
      return mostPressing(this.rows);
    },
    openId() {
      const id = this.$route?.params?.id;

      return typeof id === 'string' && id ? id : null;
    },
    openRow() {
      return this.rows.find((r) => r.row.id === this.openId) || null;
    },
    /** Position in the full triage order, so the peek can step through every control. */
    pos() {
      return this.allOrder.indexOf(this.openId) + 1;
    },
    activeId() {
      return this.openRow ? this.openId : this.cursor;
    },
    wide() {
      return this.width >= WIDE_PX;
    },
    freshness() {
      const src = this.controls?.source;

      if (!src) {
        return '';
      }

      return COPY.page.freshness(age(this.now - this.readAt), (src.commit || '').slice(0, 7), absDate(src.committedAt));
    },
    sourceUrl() {
      return repoUrl(this.controls);
    },
    auditMap() {
      return typeState(this.$store, TYPES.REPORT) === 'ready' ? auditByPolicy(listFor(this.$store, TYPES.REPORT)) : null;
    },
    events() {
      return this.$store.getters[`${ STORE }/timeline`] || [];
    },
    startedAt() {
      return this.$store.getters[`${ STORE }/startedAt`] || null;
    },
    simulating() {
      return !!this.$store.getters[`${ STORE }/isSimulating`];
    },
    /** The health line: which of the four sources were read. */
    health() {
      const st = (t) => typeState(this.$store, t);
      const mapTypes = this.controls ? typesIn(this.controls) : [];
      const sources = [
        { key: 'map', states: [this.mapStatus.state === 'ready' ? 'ready' : this.mapStatus.state] },
        {
          key: 'objects', states: mapTypes.map(st), soft: true
        },
        { key: 'fleet', states: [st(TYPES.GIT_REPO), st(TYPES.BUNDLE)] },
        { key: 'audit', states: [st(TYPES.REPORT)] },
      ];
      const bad = [];
      let reading = false;

      for (const s of sources) {
        const hard = s.states.find((x) => x === 'error' || x === 'invalid' || (x === 'missing' && !s.soft));

        if (hard) {
          bad.push(`${ COPY.health.source[s.key] } (${ COPY.health.why[hard] || COPY.health.why.error })`);
        } else if (s.states.some((x) => x !== 'ready' && x !== 'missing')) {
          reading = true;
        }
      }
      if (bad.length) {
        return { ok: false, text: COPY.health.notRead(bad.length, bad.join(', ')) };
      }

      return { ok: !reading, text: reading ? COPY.health.reading(sources.length) : COPY.health.all(sources.length) };
    },
  },

  watch: {
    signature() {
      this.readAt = Date.now();
    },
    order: {
      immediate: true,
      handler(ids) {
        if (!ids.includes(this.cursor)) {
          this.cursor = ids[0] || null;
        }
      },
    },
  },

  mounted() {
    const types = [...new Set([...EXTRA_TYPES, TYPES.GIT_REPO, TYPES.BUNDLE, TYPES.BUNDLE_DEPLOY])];

    // Watchers first, synchronously, so Vue stops them when the page unmounts.
    observeTypes(this, [...new Set([...DRIFT_TYPES, TYPES.GIT_REPO, TYPES.BUNDLE_DEPLOY])]);
    // Local only (D-79): on a typed URL for another cluster the page says so and lists nothing there.
    if (!this.notLocal) {
      this.$store.dispatch(`${ STORE }/prefetch`, {
        types, allowFixtureSwitch: true, controls: true
      });
    }
    this.unbind = listenKeys(this.onAction);
    this.timer = setInterval(() => {
      this.now = Date.now();
    }, 1000);
    this.measure();
    if (typeof ResizeObserver !== 'undefined' && this.$refs.body) {
      this.observer = new ResizeObserver((entries) => {
        this.width = entries[0]?.contentRect?.width || 0;
      });
      this.observer.observe(this.$refs.body);
    }
  },

  beforeUnmount() {
    this.unbind?.();
    clearInterval(this.timer);
    this.observer?.disconnect();
  },

  methods: {
    /** Measure before the peek first renders, so it never opens as a sheet and then jumps to a column. */
    measure() {
      this.width = this.$refs.body?.getBoundingClientRect?.().width || 0;
      this.measured = true;
    },
    route(id, query) {
      return {
        name:   `c-cluster-${ PRODUCT }-${ CONTROLS_PAGE }`,
        params: {
          cluster: this.clusterId, product: PRODUCT, ...(id ? { id } : {})
        },
        query,
      };
    },
    cleanQuery(patch) {
      const query = { ...this.query, ...patch };

      Object.keys(query).forEach((k) => {
        if (query[k] === undefined || query[k] === null || query[k] === '') {
          delete query[k];
        }
      });

      return query;
    },
    setFilter(patch) {
      this.$router.replace(this.route(this.openId, this.cleanQuery(filterToQuery({ ...this.filter, ...patch }))));
    },
    clearFilter() {
      this.setFilter({ status: null, q: '' });
    },
    open(id, { fix = false } = {}) {
      this.cursor = id;
      this.$router.replace(this.route(id, this.cleanQuery({ fix: fix ? id : undefined })));
    },
    close() {
      const id = this.openId;

      this.$router.replace(this.route(null, this.cleanQuery({ fix: undefined })));
      this.cursor = id;
      this.$nextTick(() => this.$refs.list?.focus?.());
    },
    /** j and k: move the cursor, or step the open peek. Rows the filter hides are skipped. */
    move(step) {
      const ids = this.openRow && !this.order.includes(this.openId) ? this.allOrder : this.order;

      if (!ids.length) {
        return;
      }
      const from = this.activeId;
      const i = ids.indexOf(from);
      const next = i < 0 ? ids[0] : ids[(i + step + ids.length) % ids.length];

      if (this.openRow) {
        this.open(next);
      } else {
        this.cursor = next;
      }
    },
    onAction(action, e) {
      const target = e.target;

      if (action === 'close') {
        if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
          target.blur?.();

          return;
        }
        if (this.openRow) {
          e.preventDefault();
          this.close();
        }

        return;
      }
      if (action === 'filter') {
        e.preventDefault();
        this.$refs.filter?.focusInput?.();
      } else if (action === 'next' || action === 'prev') {
        e.preventDefault();
        this.move(action === 'next' ? 1 : -1);
      } else if (action === 'open') {
        // Enter opens only from the list itself; on a button it is that button's click.
        const onList = !target?.closest?.('button, a, summary, select, input, textarea, [data-ag-peek]');

        if (onList && this.cursor && !this.openRow) {
          e.preventDefault();
          this.open(this.cursor);
        }
      }
    },
    commitText(o) {
      if (!o.obj) {
        return '';
      }
      const c = commitFor(o.obj, listFor(this.$store, TYPES.BUNDLE) || [], listFor(this.$store, TYPES.GIT_REPO) || []);

      if (c.via === 'bundle') {
        return COPY.commitFrom.bundle(c.bundle, (c.commit || '').slice(0, 7));
      }

      return c.via === 'gitrepo' ? COPY.commitFrom.gitrepo(c.repo, (c.commit || '').slice(0, 7)) : COPY.commitFrom.none;
    },
    simulate() {
      this.$store.dispatch(`${ STORE }/simulateEditAndRevert`);
    },
    async useLive() {
      await this.$router.replace(this.route(this.openId, this.cleanQuery({ 'aegis-fixtures': '0' })));
      if (this.clusterId && this.clusterId !== LOCAL_CLUSTER) {
        this.$store.dispatch(`${ STORE }/setFixtures`, false);

        return;
      }
      this.$store.dispatch(`${ STORE }/prefetch`, {
        types: [...EXTRA_TYPES, TYPES.GIT_REPO, TYPES.BUNDLE, TYPES.BUNDLE_DEPLOY], allowFixtureSwitch: true, controls: true
      });
    },
  },
};
</script>

<template>
  <AgRoot>
    <div
      class="ag-page"
      data-testid="ag-controls"
    >
      <PageBar
        :product="copy.product"
        :title="copy.page.title"
        :count="controls ? rows.length : null"
        :freshness="freshness"
      />

      <p
        v-if="sample"
        class="ag-notice"
        data-testid="ag-sample"
      >
        <StatusDot tone="info" />
        <span>{{ copy.page.sample }}</span>
        <button
          type="button"
          class="ag-link"
          data-testid="ag-use-live"
          @click="useLive"
        >
          {{ copy.page.useLive }}
        </button>
      </p>
      <p
        v-if="notLocal"
        class="ag-notice"
        data-testid="ag-notlocal"
      >
        <StatusDot tone="none" />
        <span>{{ copy.page.notLocal }}</span>
      </p>

      <div
        ref="body"
        class="ag-body"
        :class="{ 'ag-body-wide': wide && openRow }"
      >
        <div class="ag-pane">
          <EmptyRow
            v-if="!controls"
            class="ag-nomap"
            :text="copy.map.status(mapStatus.state)"
            data-testid="ag-nomap"
          />
          <template v-else>
            <MostPressing
              :pressing="pressing"
              @open="open($event)"
              @fix="open($event, { fix: true })"
            />
            <StatusFilter
              ref="filter"
              :counts="counts"
              :total="rows.length"
              :shown="visible.length"
              :status="filter.status"
              :q="filter.q"
              @status="setFilter({ status: $event })"
              @q="setFilter({ q: $event })"
            />
            <DriftLine
              :events="events"
              :started-at="startedAt"
              :now="now"
              :sample="sample"
              :simulating="simulating"
              @simulate="simulate"
            />
            <TriageList
              ref="list"
              :groups="groups"
              :active-id="activeId"
              :open-id="openId"
              :label="copy.page.listLabel"
              @open="open($event)"
              @move="move"
            >
              <p
                v-if="!visible.length"
                class="ag-nomatch"
                data-testid="ag-nomatch"
              >
                {{ copy.filter.none }}
                <button
                  type="button"
                  class="ag-link"
                  @click="clearFilter"
                >
                  {{ copy.filter.clear }}
                </button>
              </p>
            </TriageList>
            <p
              class="ag-health"
              :class="{ 'ag-health-bad': !health.ok }"
              data-testid="ag-health"
            >
              {{ health.text }}
            </p>
          </template>
        </div>

        <PeekPanel
          v-if="openRow && measured"
          :key="wide ? 'column' : 'sheet'"
          :sheet="!wide"
          :label="`${ openRow.row.id } ${ openRow.row.risk }`"
          @close="close"
        >
          <ControlPeek
            :resolved="openRow"
            :pos="pos"
            :total="rows.length"
            :doc="controls"
            :repo-url="sourceUrl"
            :audit="auditMap"
            :commit-text="commitText"
            :read-at="readAt"
            :focus-fix="query.fix === openId"
            @close="close"
            @step="move"
          />
        </PeekPanel>
      </div>
    </div>
  </AgRoot>
</template>

<style lang="scss" scoped>
.ag-page { padding-bottom: 32px; }

.ag-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 8px 16px;
  border-bottom: 1px solid var(--ag-line);
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
}

.ag-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  padding: 16px 0 0;
}

.ag-body-wide { grid-template-columns: minmax(0, 1fr) 400px; }

// The page pane is the only boxed surface: no cards inside it.
.ag-pane {
  min-width: 0;
  overflow: clip;
  border: 1px solid var(--ag-line);
  border-radius: 8px;
  background: var(--ag-card);
}

.ag-nomap { margin: 16px; }

.ag-nomatch {
  margin: 0;
  padding: 16px;
  color: var(--ag-muted);

  .ag-link { margin-left: 6px; }
}

.ag-health {
  margin: 0;
  padding: 8px 16px;
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
}

.ag-health-bad { color: var(--ag-ink); }
</style>
