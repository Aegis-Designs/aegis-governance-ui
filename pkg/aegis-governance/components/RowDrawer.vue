<script>
import InForceChip from './InForceChip.vue';
import { COPY } from '../utils/copy';
import { parseBudgets, parseGuards } from '../utils/budgets';
import { dirUrl, fileUrl } from '../utils/ledger';
import { toYaml } from '../utils/yaml';
import { auditFor } from '../utils/audit';
import { TYPES } from '../types';

/**
 * Detail for one Ledger row: the files at the pinned commit, every object with
 * the facts its chip was built from, the declared budgets and guards parsed from
 * the live spec, and the live spec of the object you pick.
 */
export default {
  name: 'AegisRowDrawer',

  components: { InForceChip },

  props: {
    resolved: { type: Object, required: true },
    commit:   { type: String, required: true },
    /** GitHub web URL of the repo the map came from; null means no links. */
    repoUrl:  { type: String, default: null },
    /** auditByPolicy() result, or null when openreports did not load. */
    audit:    { type: Object, default: null },
  },

  emits: ['close'],

  data() {
    return { copy: COPY, picked: null };
  },

  computed: {
    row() {
      return this.resolved.row;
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
  },

  watch: {
    resolved: {
      immediate: true,
      handler(r, old) {
        if (!old || old.row.id !== r.row.id) {
          const first = r.objects.find((o) => o.obj);

          this.picked = first ? this.key(first) : null;
        }
      },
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
    @keydown.esc="$emit('close')"
  >
    <header class="aegis-drawer-head">
      <div>
        <h2 class="m-0">
          {{ row.id }} {{ row.risk }}
        </h2>
        <div
          v-if="row.id2025 && row.id2025 !== 'n/a'"
          class="text-muted"
        >
          {{ copy.drawer.id2025 }}: {{ row.id2025 }}
        </div>
      </div>
      <button
        ref="close"
        type="button"
        class="btn btn-sm role-secondary"
        @click="$emit('close')"
      >
        {{ copy.drawer.close }}
      </button>
    </header>

    <p
      v-if="row.related"
      class="text-muted"
    >
      {{ copy.drawer.related }}: {{ row.related }}
    </p>

    <h3>{{ copy.drawer.files }}</h3>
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

    <h3>{{ copy.drawer.objects }}</h3>
    <table class="aegis-objects">
      <tbody>
        <tr
          v-for="o in resolved.objects"
          :key="key(o)"
          :class="{ picked: picked === key(o) }"
        >
          <td class="text-muted">
            {{ o.ref.kind }}
          </td>
          <td>
            <button
              type="button"
              class="aegis-linkish"
              :disabled="!o.obj"
              @click="picked = key(o)"
            >
              {{ o.ref.namespace ? `${ o.ref.namespace }/` : '' }}{{ o.ref.name }}
            </button>
          </td>
          <td>
            <InForceChip :chip="o.chip" />
          </td>
        </tr>
      </tbody>
    </table>
    <p
      v-if="showAcceptedNote"
      class="aegis-note"
    >
      {{ copy.drawer.acceptedNote }}
    </p>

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
            <th>{{ copy.drawer.requests }}</th>
            <th>{{ copy.drawer.burst }}</th>
            <th>{{ copy.drawer.tokens }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(r, i) in b.rows"
            :key="i"
          >
            <td>{{ r.tenant || copy.drawer.fallback }}</td>
            <td>{{ num(r.requestsPerMinute) }}</td>
            <td>{{ num(r.burst) }}</td>
            <td>{{ num(r.tokensPerHour) }}</td>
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
            <td>{{ r.guard || '-' }}</td>
            <td>{{ r.action || '-' }}</td>
            <td>{{ r.statusCode || '-' }}</td>
            <td>{{ r.builtins.join(', ') || '-' }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <template v-if="tenants.length || vcps.length">
      <h3>{{ copy.tenant.title }}</h3>
      <p class="text-muted">
        {{ copy.tenant.note }}
      </p>
      <table
        v-for="t in tenants"
        :key="`t-${ t.ref.namespace }`"
        class="aegis-table mb-10"
        data-testid="aegis-tenant"
      >
        <caption class="aegis-caption">
          {{ t.ref.namespace }} <span class="text-muted">({{ copy.tenant.binding }})</span>
          <InForceChip :chip="t.chip" />
        </caption>
        <thead>
          <tr>
            <th>{{ copy.tenant.resource }}</th>
            <th>{{ copy.tenant.used }}</th>
            <th>{{ copy.tenant.hard }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="l in t.tenant.lines"
            :key="l.resource"
            :class="{ 'aegis-near': l.over }"
          >
            <td>{{ l.resource }}</td>
            <td>{{ l.usedText }}</td>
            <td>{{ l.hardText }}</td>
          </tr>
        </tbody>
      </table>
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
    </template>

    <template v-if="auditRows.length">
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
            <th>pass</th>
            <th>fail</th>
            <th>{{ copy.audit.failIn }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in auditRows"
            :key="r.name"
          >
            <td>{{ r.name }}</td>
            <template v-if="r.a">
              <td>{{ r.a.pass }}</td>
              <td>{{ r.a.fail }}</td>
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
    </template>

    <dl class="aegis-meta">
      <dt>{{ copy.drawer.beat }}</dt>
      <dd>{{ row.beat || '-' }}</dd>
      <dt>{{ copy.drawer.gates }}</dt>
      <dd>{{ row.gates.join(', ') || '-' }}</dd>
      <dt>{{ copy.drawer.evidence }}</dt>
      <dd>{{ row.evidence || '-' }}</dd>
      <dt v-if="row.gap">
        {{ copy.drawer.gap }}
      </dt>
      <dd v-if="row.gap">
        {{ row.gap }}
      </dd>
    </dl>

    <h3>{{ copy.drawer.yaml }}</h3>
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
  </aside>
</template>

<style lang="scss" scoped>
.aegis-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  width: min(640px, 100vw);
  overflow-y: auto;
  padding: 16px 20px 40px;
  border-left: 1px solid var(--border);
  background: var(--body-bg);
  box-shadow: -4px 0 16px var(--shadow, rgba(0, 0, 0, 0.15));

  h3 {
    margin: 18px 0 6px;
  }
}

.aegis-drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.aegis-files {
  margin: 0;
  padding-left: 16px;
  font-family: monospace;
  font-size: 13px;
}

.aegis-sha {
  margin-left: 6px;
  color: var(--muted);
}

.aegis-objects, .aegis-table {
  width: 100%;
  border-collapse: collapse;

  td, th {
    padding: 4px 6px;
    border-bottom: 1px solid var(--border);
    text-align: left;
    vertical-align: top;
  }
}

.aegis-objects tr.picked td {
  background: var(--sortable-table-hover-bg, var(--accent-btn));
}

.aegis-linkish {
  padding: 0;
  border: 0;
  background: none;
  color: var(--link);
  cursor: pointer;
  font-family: monospace;
  text-align: left;

  &:disabled {
    color: var(--muted);
    cursor: default;
  }
}

.aegis-note {
  margin-top: 8px;
  padding: 6px 10px;
  border-left: 3px solid var(--info);
  background: var(--box-bg, transparent);
}

.aegis-meta {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 14px;
  margin-top: 18px;

  dt { color: var(--muted); }
  dd { margin: 0; }
}

.aegis-caption {
  caption-side: top;
  text-align: left;
  font-family: monospace;
  padding-bottom: 4px;
}

.aegis-near td {
  color: var(--warning);
}

.aegis-yaml {
  max-height: 50vh;
  overflow: auto;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 12px;
}
</style>
