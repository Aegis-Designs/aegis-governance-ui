<script>
import InForceChip from './InForceChip.vue';
import MixBar from './MixBar.vue';
import ToneGlyph from './ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { parseBudgets, parseGuards } from '../utils/budgets';
import { dirUrl, fileUrl } from '../utils/ledger';
import { toYaml } from '../utils/yaml';
import { auditFor } from '../utils/audit';
import { barFraction, mixOf, riskParts } from '../utils/posture';
import { fixKind } from '../utils/remedy';
import { TYPES } from '../types';

const TAB_ORDER = ['summary', 'objects', 'tenants', 'audit', 'files', 'spec'];

/**
 * Detail for one Ledger row, in tabs: a summary with the declared budgets and
 * guards, every object with the facts its chip was read from, tenant quota used
 * against hard, audit counts, the files at the pinned commit and the live spec.
 * The breadcrumb grows when you open one object; Esc steps back out.
 */
export default {
  name: 'AegisRowDrawer',

  components: {
    InForceChip, MixBar, ToneGlyph
  },

  props: {
    resolved:   { type: Object, required: true },
    commit:     { type: String, required: true },
    /** GitHub web URL of the repo the map came from; null means no links. */
    repoUrl:    { type: String, default: null },
    /** auditByPolicy() result, or null when openreports did not load. */
    audit:      { type: Object, default: null },
    prev:       { type: String, default: null },
    next:       { type: String, default: null },
    initialTab: { type: String, default: null },
  },

  emits: ['close', 'go', 'fix'],

  data() {
    return {
      copy: COPY, picked: null, tab: 'summary', focusObj: null
    };
  },

  computed: {
    row() {
      return this.resolved.row;
    },
    fix() {
      return fixKind(this.row);
    },
    parts() {
      return riskParts(this.row.risk);
    },
    mix() {
      return mixOf(this.resolved.objects);
    },
    tabs() {
      return TAB_ORDER.filter((t) => (t === 'tenants' ? this.tenants.length || this.vcps.length : t === 'audit' ? this.auditRows.length : true));
    },
    agpols() {
      return this.resolved.objects.filter((o) => o.ref.type === TYPES.AGPOL && o.obj);
    },
    budgetSources() {
      return this.agpols
        .map((o) => ({ name: o.ref.name, rows: parseBudgets(o.obj.spec) }))
        .filter((b) => b.rows.length);
    },
    guardSources() {
      return this.agpols
        .map((o) => ({ name: o.ref.name, rows: parseGuards(o.obj.spec, 'request') }))
        .filter((g) => g.rows.length);
    },
    tenants() {
      return this.resolved.objects.filter((o) => o.tenant);
    },
    vcps() {
      return this.resolved.objects.filter((o) => o.ref.type === TYPES.K3K_VCP && o.obj);
    },
    unbound() {
      return this.resolved.objects.filter((o) => o.unbound).map((o) => o.unbound);
    },
    notRead() {
      return this.resolved.objects.some((o) => o.notRead);
    },
    auditRows() {
      if (!this.audit) {
        return [];
      }

      return this.resolved.objects
        .filter((o) => (o.ref.type === TYPES.CAP || o.ref.type === TYPES.CAPG) && o.obj)
        .map((o) => ({ name: o.ref.name, a: auditFor(this.audit, o.ref.type, o.ref.name) }));
    },
    showBudgetNote() {
      return this.budgetSources.length > 0;
    },
    showAcceptedNote() {
      return this.agpols.length > 0;
    },
    pickedObject() {
      return this.resolved.objects.find((o) => this.key(o) === this.picked && o.obj);
    },
    pickedYaml() {
      return this.pickedObject ? toYaml(this.pickedObject.obj.spec) : '';
    },
    focused() {
      return this.resolved.objects.find((o) => this.key(o) === this.focusObj) || null;
    },
    focusedYaml() {
      return this.focused?.obj ? toYaml(this.focused.obj.spec) : '';
    },
    crumbTail() {
      if (this.focused) {
        return this.focused.ref.name;
      }

      return this.tab === 'summary' ? null : COPY.tabs[this.tab];
    },
  },

  watch: {
    resolved: {
      immediate: true,
      handler(r, old) {
        if (!old || old.row.id !== r.row.id) {
          const first = r.objects.find((o) => o.obj);

          this.picked = first ? this.key(first) : null;
          this.focusObj = null;
          // A new drawer opens on the tab asked for; stepping to the next row keeps the tab you were on.
          if (!old) {
            this.tab = this.initialTab && TAB_ORDER.includes(this.initialTab) ? this.initialTab : 'summary';
          }
        }
      },
    },
    tabs(list) {
      if (!list.includes(this.tab)) {
        this.tab = 'summary';
      }
    },
  },

  mounted() {
    this.$refs.close?.focus?.();
  },

  methods: {
    key(o) {
      return `${ o.ref.type }/${ o.ref.namespace || '' }/${ o.ref.name }`;
    },
    link(f) {
      if (!this.repoUrl) {
        return null;
      }

      return f.kind === 'dir' || f.kind === 'glob' ? dirUrl(this.repoUrl, this.commit, f.path.replace(/\/[^/]*\*.*$/, '')) : fileUrl(this.repoUrl, this.commit, f.path);
    },
    num(n) {
      return n === undefined ? '-' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    },
    pct(l) {
      const f = barFraction(l.used, l.hard);

      return f === undefined ? null : `${ f * 100 }%`;
    },
    setTab(t) {
      this.tab = t;
      this.focusObj = null;
    },
    onTabKey(e, i) {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;

      if (step) {
        const t = this.tabs[(i + step + this.tabs.length) % this.tabs.length];

        this.setTab(t);
        this.$nextTick(() => this.$refs[`tab-${ t }`]?.[0]?.focus?.());
      }
    },
    openObject(o) {
      this.focusObj = this.key(o);
      if (o.obj) {
        this.picked = this.key(o);
      }
    },
    /** Esc: out of one object first, then close the drawer. */
    escape() {
      if (this.focusObj) {
        this.focusObj = null;
      } else {
        this.$emit('close');
      }
    },
  },
};
</script>

<template>
  <aside
    class="aegis-drawer"
    role="dialog"
    aria-modal="false"
    :aria-label="`${ row.id } ${ row.risk }`"
    data-testid="aegis-drawer"
    @keydown.esc.stop.prevent="escape"
  >
    <header class="aegis-drawer-head">
      <nav
        class="aegis-crumbs"
        :aria-label="copy.tabs.crumbNav"
      >
        <button
          type="button"
          class="aegis-linkish"
          @click="$emit('close')"
        >
          {{ copy.tabs.crumb }}
        </button>
        <span aria-hidden="true">›</span>
        <button
          v-if="crumbTail"
          type="button"
          class="aegis-linkish"
          @click="setTab('summary')"
        >
          {{ row.id }} {{ parts.name }}
        </button>
        <span
          v-else
          aria-current="page"
        >{{ row.id }} {{ parts.name }}</span>
        <template v-if="crumbTail">
          <span aria-hidden="true">›</span>
          <span
            aria-current="page"
            data-testid="aegis-crumb-tail"
          >{{ crumbTail }}</span>
        </template>
      </nav>
      <div class="aegis-drawer-nav">
        <button
          v-if="fix"
          type="button"
          class="btn btn-sm"
          :class="fix === 'escalate' ? 'aegis-fix-btn-triage' : 'role-primary'"
          data-testid="aegis-drawer-fix"
          @click="$emit('fix')"
        >
          {{ fix === 'escalate' ? copy.fix.needsTriage : copy.fix.button }}
        </button>
        <button
          type="button"
          class="btn btn-sm role-secondary"
          :disabled="!prev"
          :aria-label="copy.tabs.prev"
          data-testid="aegis-prev"
          @click="$emit('go', prev)"
        >
          ‹ {{ prev || '' }}
        </button>
        <button
          type="button"
          class="btn btn-sm role-secondary"
          :disabled="!next"
          :aria-label="copy.tabs.next"
          data-testid="aegis-next"
          @click="$emit('go', next)"
        >
          {{ next || '' }} ›
        </button>
        <button
          ref="close"
          type="button"
          class="btn btn-sm role-secondary"
          @click="$emit('close')"
        >
          {{ copy.drawer.close }}
        </button>
      </div>
    </header>

    <div class="aegis-drawer-title">
      <h2 class="m-0">
        <span class="aegis-drawer-id">{{ row.id }}</span> {{ row.risk }}
      </h2>
      <div class="aegis-drawer-meta">
        <span class="aegis-tone-tag">
          <ToneGlyph :tone="resolved.tone" />
          {{ copy.posture.toneName[resolved.tone] }}: {{ copy.posture.toneMeaning[resolved.tone] }}
        </span>
        <span
          v-if="row.id2025 && row.id2025 !== 'n/a'"
          class="text-muted"
        >{{ copy.drawer.id2025 }}: {{ row.id2025 }}</span>
      </div>
    </div>

    <div
      class="aegis-tabs"
      role="tablist"
    >
      <button
        v-for="(t, i) in tabs"
        :id="`aegis-tab-${ t }`"
        :key="t"
        :ref="`tab-${ t }`"
        type="button"
        role="tab"
        class="aegis-tab"
        :class="{ on: tab === t && !focused }"
        :aria-selected="String(tab === t)"
        :aria-controls="`aegis-pane-${ t }`"
        :tabindex="tab === t ? 0 : -1"
        :data-testid="`aegis-tab-${ t }`"
        @click="setTab(t)"
        @keydown="onTabKey($event, i)"
      >
        {{ copy.tabs[t] }}
      </button>
    </div>

    <div class="aegis-drawer-body">
      <!-- One object, opened from the Objects tab -->
      <section
        v-if="focused"
        class="aegis-object"
        data-testid="aegis-object"
      >
        <button
          type="button"
          class="aegis-linkish aegis-back"
          @click="focusObj = null"
        >
          ‹ {{ copy.tabs.back }}
        </button>
        <h3>
          <span class="text-muted">{{ focused.ref.kind }}</span>
          {{ focused.ref.namespace ? `${ focused.ref.namespace }/` : '' }}{{ focused.ref.name }}
        </h3>
        <InForceChip
          :chip="focused.chip"
          no-popover
        />
        <h4>{{ copy.popover.facts }}</h4>
        <dl
          v-if="focused.chip.facts.length"
          class="aegis-meta"
        >
          <template
            v-for="(f, i) in focused.chip.facts"
            :key="i"
          >
            <dt>{{ f.label }}</dt>
            <dd>
              <ToneGlyph
                v-if="f.tone"
                :tone="f.tone"
                :size="10"
              />
              {{ f.value }}
            </dd>
          </template>
        </dl>
        <p
          v-else
          class="text-muted"
        >
          {{ focused.chip.text }}
        </p>
        <h4>{{ copy.drawer.yaml }}</h4>
        <pre
          v-if="focusedYaml"
          class="aegis-yaml"
        >{{ focusedYaml }}</pre>
        <p
          v-else
          class="text-muted"
        >
          {{ focused.chip.text }}
        </p>
      </section>

      <div v-show="!focused">
        <!-- Summary -->
        <section
          v-show="tab === 'summary'"
          id="aegis-pane-summary"
          role="tabpanel"
          aria-labelledby="aegis-tab-summary"
        >
          <dl class="aegis-meta">
            <dt>{{ copy.drawer.beat }}</dt>
            <dd>{{ row.beat || '-' }}</dd>
            <dt>{{ copy.drawer.gap }}</dt>
            <dd :class="{ 'text-muted': !row.gap }">
              {{ row.gap || copy.layout.noGap }}
            </dd>
            <dt>{{ copy.drawer.gates }}</dt>
            <dd class="aegis-mono">
              {{ row.gates.join(', ') || '-' }}
            </dd>
            <dt>{{ copy.drawer.evidence }}</dt>
            <dd>{{ row.evidence || '-' }}</dd>
            <template v-if="row.related">
              <dt>{{ copy.drawer.related }}</dt>
              <dd>{{ row.related }}</dd>
            </template>
            <dt>{{ copy.drawer.objects }}</dt>
            <dd>
              <MixBar
                v-if="resolved.objects.length"
                :mix="mix"
              />
              <span
                v-else
                class="text-muted"
              >{{ row.noClusterControl ? copy.row.noClusterControl : copy.row.noObjects }}</span>
            </dd>
          </dl>

          <template
            v-for="b in budgetSources"
            :key="`b-${ b.name }`"
          >
            <h3>{{ copy.drawer.declared }}</h3>
            <p class="text-muted">
              {{ copy.drawer.declaredNote }} ({{ b.name }})
            </p>
            <table
              class="aegis-table"
              data-testid="aegis-budgets"
            >
              <thead>
                <tr>
                  <th>{{ copy.drawer.tenant }}</th>
                  <th class="num">
                    {{ copy.drawer.requests }}
                  </th>
                  <th class="num">
                    {{ copy.drawer.burst }}
                  </th>
                  <th class="num">
                    {{ copy.drawer.tokens }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(r, i) in b.rows"
                  :key="i"
                >
                  <td class="aegis-mono">
                    {{ r.tenant || copy.drawer.fallback }}
                  </td>
                  <td class="num">
                    {{ num(r.requestsPerMinute) }}
                  </td>
                  <td class="num">
                    {{ num(r.burst) }}
                  </td>
                  <td class="num">
                    {{ num(r.tokensPerHour) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </template>
          <p
            v-if="showBudgetNote"
            class="aegis-note"
          >
            <strong>{{ copy.drawer.notShown }}:</strong> {{ copy.drawer.budgetLeft }}
          </p>

          <template
            v-for="g in guardSources"
            :key="`g-${ g.name }`"
          >
            <h3>{{ copy.drawer.guards }}</h3>
            <p class="text-muted">
              {{ copy.drawer.guardsNote }} {{ g.name }}
            </p>
            <table class="aegis-table">
              <thead>
                <tr>
                  <th>{{ copy.drawer.guardName }}</th>
                  <th>{{ copy.drawer.action }}</th>
                  <th>{{ copy.drawer.httpStatus }}</th>
                  <th>{{ copy.drawer.builtins }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(r, i) in g.rows"
                  :key="i"
                >
                  <td class="aegis-mono">
                    {{ r.guard || '-' }}
                  </td>
                  <td>{{ r.action || '-' }}</td>
                  <td>{{ r.statusCode || '-' }}</td>
                  <td>{{ r.builtins.join(', ') || '-' }}</td>
                </tr>
              </tbody>
            </table>
          </template>
          <p
            v-if="showAcceptedNote"
            class="aegis-note"
          >
            {{ copy.drawer.acceptedNote }}
          </p>
        </section>

        <!-- Objects -->
        <section
          v-show="tab === 'objects'"
          id="aegis-pane-objects"
          role="tabpanel"
          aria-labelledby="aegis-tab-objects"
        >
          <p
            v-if="!resolved.objects.length"
            class="text-muted"
          >
            {{ row.noClusterControl ? copy.row.noClusterControl : copy.row.noObjects }}
          </p>
          <ul class="aegis-objects">
            <li
              v-for="o in resolved.objects"
              :key="key(o)"
            >
              <button
                type="button"
                class="aegis-object-row"
                :data-testid="`aegis-obj-${ o.ref.name }`"
                @click="openObject(o)"
              >
                <span class="aegis-object-kind">{{ o.ref.kind }}</span>
                <span class="aegis-object-name">{{ o.ref.namespace ? `${ o.ref.namespace }/` : '' }}{{ o.ref.name }}</span>
                <span class="aegis-object-chip">
                  <ToneGlyph :tone="o.chip.tone" />
                  {{ o.chip.text }}
                </span>
                <span
                  class="aegis-object-go"
                  aria-hidden="true"
                >›</span>
              </button>
            </li>
          </ul>
          <p
            v-if="showAcceptedNote"
            class="aegis-note"
          >
            {{ copy.drawer.acceptedNote }}
          </p>
        </section>

        <!-- Tenants -->
        <section
          v-if="tenants.length || vcps.length"
          v-show="tab === 'tenants'"
          id="aegis-pane-tenants"
          role="tabpanel"
          aria-labelledby="aegis-tab-tenants"
        >
          <h3>{{ copy.tenant.title }}</h3>
          <p class="text-muted">
            {{ copy.tenant.note }}
          </p>
          <div
            v-for="t in tenants"
            :key="`t-${ t.ref.namespace }`"
            class="aegis-tenant"
            data-testid="aegis-tenant"
          >
            <div class="aegis-tenant-head">
              <span class="aegis-mono"><strong>{{ t.ref.namespace }}</strong></span>
              <span class="text-muted">({{ copy.tenant.binding }})</span>
              <InForceChip :chip="t.chip" />
            </div>
            <table class="aegis-table aegis-quota">
              <thead>
                <tr>
                  <th>{{ copy.tenant.resource }}</th>
                  <th class="aegis-quota-bar-col" />
                  <th class="num">
                    {{ copy.tenant.used }}
                  </th>
                  <th class="num">
                    {{ copy.tenant.hard }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="l in t.tenant.lines"
                  :key="l.resource"
                  :class="{ 'aegis-near': l.over }"
                >
                  <td class="aegis-mono">
                    {{ l.resource }}
                  </td>
                  <td>
                    <span
                      v-if="pct(l) !== null"
                      class="aegis-quota-bar"
                      aria-hidden="true"
                    >
                      <span
                        class="aegis-quota-used"
                        :style="{ width: pct(l) }"
                      />
                    </span>
                  </td>
                  <td class="num">
                    {{ l.usedText }}
                  </td>
                  <td class="num">
                    {{ l.hardText }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p
            v-for="u in unbound"
            :key="`u-${ u }`"
            class="aegis-note"
            data-testid="aegis-unbound"
          >
            {{ copy.tenant.unboundNote(u) }}
          </p>
          <p
            v-if="notRead"
            class="aegis-note"
            data-testid="aegis-tenant-notread"
          >
            {{ copy.tenant.notLoaded }}
          </p>
        </section>

        <!-- Audit -->
        <section
          v-if="auditRows.length"
          v-show="tab === 'audit'"
          id="aegis-pane-audit"
          role="tabpanel"
          aria-labelledby="aegis-tab-audit"
        >
          <h3>{{ copy.audit.title }}</h3>
          <p class="text-muted">
            {{ copy.audit.note }}
          </p>
          <table
            class="aegis-table"
            data-testid="aegis-audit-table"
          >
            <thead>
              <tr>
                <th>{{ copy.audit.policy }}</th>
                <th class="num">
                  pass
                </th>
                <th class="num">
                  fail
                </th>
                <th>{{ copy.audit.failIn }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in auditRows"
                :key="r.name"
              >
                <td class="aegis-mono">
                  {{ r.name }}
                </td>
                <template v-if="r.a">
                  <td class="num">
                    {{ r.a.pass }}
                  </td>
                  <td class="num">
                    {{ r.a.fail }}
                  </td>
                  <td>{{ r.a.failNamespaces.join(', ') || '-' }}</td>
                </template>
                <td
                  v-else
                  colspan="3"
                  class="text-muted"
                >
                  {{ copy.audit.none }}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- Files -->
        <section
          v-show="tab === 'files'"
          id="aegis-pane-files"
          role="tabpanel"
          aria-labelledby="aegis-tab-files"
        >
          <ul
            v-if="row.files.length"
            class="aegis-files"
          >
            <li
              v-for="f in row.files"
              :key="f.path"
            >
              <a
                v-if="f.resolved && link(f)"
                :href="link(f)"
                target="_blank"
                rel="noopener noreferrer nofollow"
                :title="copy.drawer.linkTitle"
              >{{ f.path }}</a>
              <span v-else>{{ f.path }} <span class="text-muted">({{ copy.drawer.unresolved }})</span></span>
              <span class="aegis-sha">@{{ commit.slice(0, 7) }}</span>
            </li>
          </ul>
          <p
            v-else
            class="text-muted"
          >
            {{ copy.drawer.noFiles }}
          </p>
        </section>

        <!-- Live spec -->
        <section
          v-show="tab === 'spec'"
          id="aegis-pane-spec"
          role="tabpanel"
          aria-labelledby="aegis-tab-spec"
        >
          <div class="aegis-spec-pick">
            <button
              v-for="o in resolved.objects.filter((x) => x.obj)"
              :key="key(o)"
              type="button"
              class="aegis-spec-btn"
              :class="{ on: picked === key(o) }"
              :aria-pressed="String(picked === key(o))"
              @click="picked = key(o)"
            >
              {{ o.ref.name }}
            </button>
          </div>
          <pre
            v-if="pickedYaml"
            class="aegis-yaml"
            data-testid="aegis-yaml"
          >{{ pickedYaml }}</pre>
          <p
            v-else
            class="text-muted"
          >
            {{ copy.drawer.yamlPick }}
          </p>
        </section>
      </div>
    </div>
  </aside>
</template>

<style lang="scss" scoped>
.aegis-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  width: min(680px, 100vw);
  border-left: 1px solid var(--border);
  background: var(--body-bg);
  box-shadow: -4px 0 16px var(--shadow, rgba(0, 0, 0, 0.15));
  font-size: 14px;

  h3 { margin: 20px 0 6px; font-size: 16px; }
  h4 { margin: 16px 0 6px; font-size: 14px; }
}

.aegis-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px 0;
}

.aegis-crumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--muted);
}

.aegis-drawer-nav {
  display: flex;
  flex: none;
  gap: 6px;

  .btn { font-family: 'Roboto Mono', Menlo, Consolas, monospace; }
}

.aegis-drawer-title {
  padding: 10px 20px 0;

  h2 { font-size: 20px; line-height: 1.3; }
}

.aegis-fix-btn-triage {
  border: 1px solid var(--warning);
  background: var(--warning-banner-bg, var(--body-bg));
  color: var(--body-text);
  font-family: inherit !important;
}

.aegis-drawer-id { font-family: 'Roboto Mono', Menlo, Consolas, monospace; }

.aegis-drawer-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: 6px;
}

.aegis-tone-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.aegis-tabs {
  display: flex;
  gap: 2px;
  margin-top: 12px;
  padding: 0 14px;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
}

.aegis-tab {
  padding: 8px 10px;
  border: 0;
  border-bottom: 3px solid transparent;
  background: none;
  color: var(--body-text);
  font: inherit;
  font-size: 14px;
  white-space: nowrap;
  cursor: pointer;

  &:hover { color: var(--link); }
  &.on { border-bottom-color: var(--primary); font-weight: 700; }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
}

.aegis-drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 8px 20px 40px;
}

.aegis-linkish {
  padding: 0;
  border: 0;
  background: none;
  color: var(--link);
  font: inherit;
  cursor: pointer;
  text-align: left;

  &:hover { text-decoration: underline; }
}

.aegis-back { margin: 10px 0 0; }

.aegis-mono { font-family: 'Roboto Mono', Menlo, Consolas, monospace; }

.aegis-meta {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 8px 18px;
  margin: 12px 0 0;

  dt { color: var(--muted); }
  dd { margin: 0; overflow-wrap: anywhere; }
}

.aegis-table {
  width: 100%;
  border-collapse: collapse;

  td, th {
    padding: 6px 8px;
    border-bottom: 1px solid var(--border);
    text-align: left;
    vertical-align: middle;
  }

  th { color: var(--muted); font-weight: 600; }
  .num { text-align: right; font-family: 'Roboto Mono', Menlo, Consolas, monospace; }
}

.aegis-note {
  margin-top: 10px;
  padding: 8px 12px;
  border-left: 3px solid var(--info);
  background: var(--box-bg, transparent);
}

.aegis-objects {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.aegis-object-row {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.4fr) minmax(0, 1fr) 12px;
  gap: 10px;
  align-items: center;
  width: 100%;
  padding: 9px 8px;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: none;
  color: var(--body-text);
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover { background: var(--sortable-table-hover-bg, var(--box-bg)); }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
}

.aegis-object-kind { color: var(--muted); font-size: 13px; }
.aegis-object-name { font-family: 'Roboto Mono', Menlo, Consolas, monospace; overflow-wrap: anywhere; }
.aegis-object-chip { display: inline-flex; align-items: center; gap: 6px; }
.aegis-object-go { color: var(--muted); }

.aegis-tenant { margin-top: 14px; }

.aegis-tenant-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.aegis-quota-bar-col { width: 34%; }

.aegis-quota-bar {
  display: block;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--border);
}

.aegis-quota-used {
  display: block;
  height: 100%;
  background: var(--info);
}

.aegis-near {
  td { font-weight: 700; }
  .aegis-quota-used { background: var(--warning); }
}

.aegis-files {
  margin: 12px 0 0;
  padding-left: 16px;
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 14px;

  li { padding: 3px 0; }
}

.aegis-sha {
  margin-left: 6px;
  color: var(--muted);
}

.aegis-spec-pick {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 12px 0 8px;
}

.aegis-spec-btn {
  padding: 3px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--body-bg);
  color: var(--body-text);
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;
  cursor: pointer;

  &.on { border-color: var(--primary); box-shadow: inset 0 -2px 0 var(--primary); }
}

.aegis-yaml {
  max-height: 60vh;
  overflow: auto;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--box-bg, transparent);
  font-size: 13px;
}
</style>
