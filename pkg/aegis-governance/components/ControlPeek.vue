<script>
import Bar from './Bar.vue';
import EmptyRow from './EmptyRow.vue';
import FixSection from './FixSection.vue';
import GateRow from './GateRow.vue';
import ObjectRow from './ObjectRow.vue';
import Prop from './Prop.vue';
import SourceLine from './SourceLine.vue';
import StatusDot from './StatusDot.vue';
import { absDate, COPY } from '../utils/copy';
import { codeOf, meaning, plainName } from '../utils/plain';
import { needsTriage, openGap, rowStatus, STATUS_TONE } from '../utils/rank';
import { rowSentence } from '../utils/sentence';
import { buildBrief } from '../utils/remedy';
import { askLiz, dropLizContext, lizAvailable } from '../utils/actions';
import { byLayer, barFraction } from '../utils/posture';
import { parseBudgets } from '../utils/budgets';
import { auditFor } from '../utils/audit';
import { fileUrl, dirUrl } from '../utils/ledger';
import { toYaml } from '../utils/yaml';
import { TYPES } from '../types';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Everything about one control, in one scroll: what it protects, the objects
 * in the cluster by layer, the gates that prove it, how to fix an open gap,
 * budgets and tenants (when the control has them), audit counts (when there
 * are any), the live spec and the sources. Sections render only when they have
 * something to say. This is the whole record; there is no other route or tab.
 */
export default {
  name: 'AgControlPeek',

  components: {
    Bar, EmptyRow, FixSection, GateRow, ObjectRow, Prop, SourceLine, StatusDot
  },

  props: {
    resolved:   { type: Object, required: true },
    pos:        { type: Number, required: true },
    total:      { type: Number, required: true },
    /** The control map doc (source repo, path, commit). */
    doc:        { type: Object, default: null },
    repoUrl:    { type: String, default: null },
    /** auditByPolicy() result, or null when openreports was not read. */
    audit:      { type: Object, default: null },
    /** (o) => the synced commit line for one object. */
    commitText: { type: Function, default: () => '' },
    readAt:     { type: Number, default: null },
    /** Open on "How to fix" (?fix=). */
    focusFix:   { type: Boolean, default: false },
  },

  emits: ['close', 'step'],

  data() {
    return {
      copy: COPY, specPick: null, lizNote: '', contextId: null
    };
  },

  computed: {
    row() {
      return this.resolved.row;
    },
    status() {
      return rowStatus(this.resolved);
    },
    tone() {
      return STATUS_TONE[this.status];
    },
    name() {
      return plainName(this.row.risk);
    },
    subtitle() {
      const code = codeOf(this.row.risk);
      const was = this.row.id2025 && this.row.id2025 !== 'n/a' ? COPY.row.was(this.row.id2025) : '';

      return [this.row.id, code, was].filter(Boolean).join(' · ');
    },
    sentence() {
      return rowSentence(this.resolved);
    },
    meaningText() {
      return meaning(this.row);
    },
    brief() {
      return openGap(this.resolved) ? buildBrief(this.row, this.doc) : null;
    },
    fixLabel() {
      return this.brief ? (needsTriage(this.resolved) ? COPY.button.needsTriage : COPY.button.howToFix) : '';
    },
    lizOk() {
      return !!this.brief && lizAvailable(this.$store);
    },
    layers() {
      return byLayer(this.resolved.objects);
    },
    hasAgpol() {
      return this.resolved.objects.some((o) => o.ref.type === TYPES.AGPOL && o.obj);
    },
    gateIds() {
      return (this.row.gates || []).filter((g) => g && g !== 'n/a').flatMap((id) => {
        const m = /^(.*?)(\d+) to (\d+)$/.exec(id);

        return m ? Array.from({ length: Math.min(20, Number(m[3]) - Number(m[2]) + 1) }, (_, k) => `${ m[1] }${ Number(m[2]) + k }`) : [id];
      });
    },
    budgets() {
      return this.resolved.objects
        .filter((o) => o.ref.type === TYPES.AGPOL && o.obj)
        .map((o) => ({ name: o.ref.name, rows: parseBudgets(o.obj.spec) }))
        .filter((b) => b.rows.length);
    },
    tenants() {
      return this.resolved.objects.filter((o) => o.tenant);
    },
    unbound() {
      return this.resolved.objects.filter((o) => o.unbound).map((o) => o.unbound);
    },
    tenantsNotRead() {
      return this.resolved.objects.some((o) => o.notRead);
    },
    showBudgets() {
      return this.budgets.length || this.tenants.length || this.unbound.length || this.tenantsNotRead;
    },
    auditRows() {
      if (!this.audit) {
        return [];
      }

      return this.resolved.objects
        .filter((o) => (o.ref.type === TYPES.CAP || o.ref.type === TYPES.CAPG) && o.obj)
        .map((o) => ({ name: o.ref.name, a: auditFor(this.audit, o.ref.type, o.ref.name) }));
    },
    specObjects() {
      return this.resolved.objects.filter((o) => o.obj && !o.derived);
    },
    picked() {
      return this.specObjects.find((o) => this.key(o) === this.specPick) || this.specObjects[0] || null;
    },
    pickedYaml() {
      return this.picked ? toYaml(this.picked.obj.spec) : '';
    },
    mapSource() {
      const src = this.doc?.source;

      return src ? COPY.peek.mapFile(src.path, (src.commit || '').slice(0, 7), absDate(src.committedAt)) : '';
    },
    mapHref() {
      const src = this.doc?.source;

      return this.repoUrl && src?.commit ? fileUrl(this.repoUrl, src.commit, src.path) : null;
    },
    readClock() {
      if (!this.readAt) {
        return '';
      }
      const d = new Date(this.readAt);

      return `${ pad(d.getHours()) }:${ pad(d.getMinutes()) }:${ pad(d.getSeconds()) }`;
    },
  },

  watch: {
    'row.id'() {
      this.specPick = null;
      this.lizNote = '';
      this.$nextTick(() => this.focusTitle());
    },
  },

  mounted() {
    if (this.focusFix) {
      this.$nextTick(() => this.goFix());
    }
  },

  beforeUnmount() {
    dropLizContext(this.$store, this.contextId);
  },

  methods: {
    key(o) {
      return `${ o.ref.type }/${ o.ref.namespace || '' }/${ o.ref.name }`;
    },
    focusTitle() {
      this.$refs.title?.focus?.({ preventScroll: true });
    },
    goFix() {
      const el = this.$refs.fix;

      el?.scrollIntoView?.({ block: 'start' });
      el?.querySelector?.('h3')?.focus?.({ preventScroll: true });
    },
    fileLink(f) {
      if (!this.repoUrl || !this.doc?.source?.commit) {
        return null;
      }

      return f.kind === 'dir' || f.kind === 'glob' ? dirUrl(this.repoUrl, this.doc.source.commit, f.path.replace(/\/[^/]*\*.*$/, '')) : fileUrl(this.repoUrl, this.doc.source.commit, f.path);
    },
    pct(l) {
      const f = barFraction(l.used, l.hard);

      return f === undefined ? null : f;
    },
    num(n) {
      return n === undefined ? '-' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    },
    async liz() {
      dropLizContext(this.$store, this.contextId);
      const r = await askLiz(this.$store, this.brief);

      this.contextId = r.contextId;
      this.lizNote = r.opened ? COPY.fix.lizOpened : r.copied ? COPY.fix.lizCopied : COPY.fix.copyFailed;
    },
  },
};
</script>

<template>
  <article
    class="ag-cp"
    :data-testid="`ag-peek-${ row.id }`"
  >
    <div class="ag-cp-head">
      <div class="ag-cp-nav">
        <span
          class="ag-meta"
          data-testid="ag-peek-pos"
        >{{ copy.peek.pos(pos, total) }}</span>
        <button
          type="button"
          class="ag-btn ag-btn-sm ag-cp-step"
          :aria-label="copy.button.prev"
          data-testid="ag-peek-prev"
          @click="$emit('step', -1)"
        >
          <span aria-hidden="true">↑</span>
        </button>
        <button
          type="button"
          class="ag-btn ag-btn-sm ag-cp-step"
          :aria-label="copy.button.next"
          data-testid="ag-peek-next"
          @click="$emit('step', 1)"
        >
          <span aria-hidden="true">↓</span>
        </button>
        <button
          type="button"
          class="ag-btn ag-btn-sm ag-cp-close"
          data-testid="ag-peek-close"
          @click="$emit('close')"
        >
          {{ copy.button.close }}
        </button>
      </div>
      <h2
        ref="title"
        class="ag-cp-title"
        tabindex="-1"
      >
        {{ name }}
      </h2>
      <p class="ag-mono ag-cp-sub">
        {{ subtitle }}
      </p>
    </div>

    <div class="ag-cp-status">
      <p class="ag-cp-status-line">
        <StatusDot :tone="tone" />
        <strong>{{ copy.status.word[status] }}</strong>
        <span class="ag-cp-sentence">{{ sentence }}</span>
      </p>
      <div
        v-if="fixLabel || lizOk"
        class="ag-cp-actions"
      >
        <button
          v-if="fixLabel"
          type="button"
          class="ag-btn ag-btn-primary"
          data-testid="ag-peek-fix"
          @click="goFix"
        >
          {{ fixLabel }}
        </button>
        <button
          v-if="lizOk"
          type="button"
          class="ag-btn"
          data-testid="ag-ask-liz"
          @click="liz"
        >
          {{ copy.button.askLiz }}
        </button>
      </div>
      <p
        v-if="lizNote"
        class="ag-meta"
        role="status"
        aria-live="polite"
      >
        {{ lizNote }}
      </p>
    </div>

    <section class="ag-cp-sec">
      <h3>{{ copy.peek.protects }}</h3>
      <dl class="ag-cp-props">
        <Prop :label="copy.peek.risk">
          {{ name }}
        </Prop>
        <Prop
          v-if="meaningText"
          :label="copy.peek.means"
        >
          {{ meaningText }}
        </Prop>
        <Prop
          v-if="row.nist"
          :label="copy.peek.nist"
        >
          {{ row.nist }}
        </Prop>
        <Prop
          v-if="row.related"
          :label="copy.peek.related"
        >
          {{ row.related }}
        </Prop>
      </dl>
    </section>

    <section
      class="ag-cp-sec"
      data-testid="ag-sec-cluster"
    >
      <h3>{{ copy.peek.cluster }}</h3>
      <EmptyRow
        v-if="!resolved.objects.length"
        :text="row.noClusterControl ? copy.sentence.byNature : copy.peek.noObjects"
      />
      <div
        v-for="g in layers"
        :key="g.layer"
        class="ag-cp-layer"
      >
        <h4>{{ copy.layers[g.layer] }}</h4>
        <ul class="ag-cp-objs">
          <ObjectRow
            v-for="o in g.objects"
            :key="key(o)"
            :o="o"
            :commit-text="commitText(o)"
          />
        </ul>
      </div>
      <p
        v-if="hasAgpol"
        class="ag-meta ag-cp-note"
      >
        {{ copy.peek.acceptedNote }}
      </p>
    </section>

    <section
      class="ag-cp-sec"
      data-testid="ag-sec-gates"
    >
      <h3>
        {{ copy.peek.gates }} <span class="ag-meta">{{ copy.peek.gatesFrom }}</span>
      </h3>
      <EmptyRow
        v-if="!gateIds.length"
        :text="copy.peek.noGates"
      />
      <ul class="ag-cp-gates">
        <GateRow
          v-for="g in gateIds"
          :id="g"
          :key="g"
          :info="(row.gateInfo || {})[g] || null"
        />
      </ul>
    </section>

    <section
      v-if="brief"
      ref="fix"
      class="ag-cp-sec"
      data-testid="ag-sec-fix"
    >
      <h3 tabindex="-1">
        {{ fixLabel === copy.button.needsTriage ? copy.button.needsTriage : copy.peek.fix }}
      </h3>
      <FixSection
        :brief="brief"
        :repo-url="repoUrl"
      />
    </section>

    <section
      v-if="showBudgets"
      class="ag-cp-sec"
      data-testid="ag-sec-budgets"
    >
      <h3>{{ copy.peek.budgets }}</h3>
      <template
        v-for="b in budgets"
        :key="`b-${ b.name }`"
      >
        <h4>{{ copy.peek.declared }} <span class="ag-mono">{{ b.name }}</span></h4>
        <table class="ag-cp-table">
          <thead>
            <tr>
              <th>{{ copy.peek.tenant }}</th>
              <th class="num">
                {{ copy.peek.requests }}
              </th>
              <th class="num">
                {{ copy.peek.burst }}
              </th>
              <th class="num">
                {{ copy.peek.tokens }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(r, i) in b.rows"
              :key="i"
            >
              <td class="ag-mono">
                {{ r.tenant || copy.peek.fallback }}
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
        <p class="ag-meta ag-cp-note">
          {{ copy.peek.declaredNote }} {{ copy.peek.budgetLeft }}
        </p>
      </template>
      <template v-if="tenants.length">
        <h4>{{ copy.peek.quota }}</h4>
        <div
          v-for="t in tenants"
          :key="`t-${ t.ref.namespace }`"
          class="ag-cp-tenant"
          data-testid="ag-tenant"
        >
          <p class="ag-cp-tenant-head">
            <StatusDot :tone="t.chip.tone" />
            <span class="ag-mono">{{ t.ref.namespace }}</span>
          </p>
          <ul class="ag-cp-quota">
            <li
              v-for="l in t.tenant.lines"
              :key="l.resource"
              :class="{ 'ag-cp-near': l.over }"
            >
              <span class="ag-mono">{{ l.resource }}</span>
              <Bar
                v-if="pct(l) !== null"
                :n="l.used"
                :m="l.hard || 1"
                :label="`${ l.resource }: ${ l.usedText } of ${ l.hardText }`"
              />
              <span class="num">{{ l.usedText }} / {{ l.hardText }}</span>
            </li>
          </ul>
        </div>
      </template>
      <p
        v-for="u in unbound"
        :key="`u-${ u }`"
        class="ag-meta ag-cp-note"
      >
        {{ copy.peek.unboundNote(u) }}
      </p>
      <EmptyRow
        v-if="tenantsNotRead"
        :text="copy.peek.notLoaded"
      />
    </section>

    <section
      v-if="auditRows.length"
      class="ag-cp-sec"
      data-testid="ag-sec-audit"
    >
      <h3>{{ copy.peek.audit }}</h3>
      <ul class="ag-cp-audit">
        <li
          v-for="a in auditRows"
          :key="a.name"
        >
          <span class="ag-mono">{{ a.name }}</span>
          <span v-if="a.a">{{ copy.peek.auditLine(a.a.fail, a.a.pass) }}<span
            v-if="a.a.failNamespaces.length"
            class="ag-meta"
          > · {{ a.a.failNamespaces.join(', ') }}</span></span>
          <span
            v-else
            class="ag-meta"
          >{{ copy.peek.auditNone }}</span>
        </li>
      </ul>
      <p class="ag-meta ag-cp-note">
        {{ copy.peek.auditNote }}
      </p>
    </section>

    <details
      class="ag-cp-sec ag-cp-fold"
      data-testid="ag-sec-spec"
    >
      <summary>
        <span
          class="ag-cp-chev"
          aria-hidden="true"
        >›</span>
        <h3>{{ copy.peek.spec }}</h3>
      </summary>
      <EmptyRow
        v-if="!specObjects.length"
        :text="copy.peek.noSpec"
      />
      <template v-else>
        <label class="ag-cp-pick">
          <span class="ag-meta">{{ copy.peek.pick }}</span>
          <select
            class="ag-cp-select"
            :value="picked ? key(picked) : ''"
            @change="specPick = $event.target.value"
          >
            <option
              v-for="o in specObjects"
              :key="key(o)"
              :value="key(o)"
            >
              {{ o.ref.kind }} {{ o.ref.name }}
            </option>
          </select>
        </label>
        <pre
          class="ag-cp-yaml"
          data-testid="ag-yaml"
        >{{ pickedYaml }}</pre>
      </template>
    </details>

    <details
      class="ag-cp-sec ag-cp-fold"
      data-testid="ag-sec-sources"
    >
      <summary>
        <span
          class="ag-cp-chev"
          aria-hidden="true"
        >›</span>
        <h3>{{ copy.peek.sources }}</h3>
      </summary>
      <ul class="ag-cp-sources">
        <SourceLine
          v-if="mapSource"
          :what="mapSource"
          :href="mapHref"
        />
        <SourceLine
          v-for="f in row.files"
          :key="f.path"
          :what="f.path"
          :href="f.resolved ? fileLink(f) : null"
          :note="f.resolved ? '' : copy.peek.unresolved"
        />
        <SourceLine
          v-for="o in resolved.objects"
          :key="`s-${ key(o) }`"
          :what="`${ o.ref.kind } ${ o.ref.namespace ? `${ o.ref.namespace }/` : '' }${ o.ref.name }`"
          :note="o.obj && readClock ? copy.peek.readAt(readClock) : copy.posture.toneName.none"
        />
      </ul>
    </details>
  </article>
</template>

<style lang="scss" scoped>
.ag-cp-head { padding-bottom: 12px; }

.ag-cp-nav {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;

  > .ag-meta { margin-right: auto; }
}

.ag-cp-step { width: 28px; justify-content: center; padding: 0; }

.ag-cp-title {
  font-size: 18px;
  font-weight: 600;
  line-height: 24px;
  outline: none;
}

.ag-cp-sub { margin: 4px 0 0; }

.ag-cp-status {
  padding: 12px 0 16px;
  border-bottom: 1px solid var(--ag-line);
}

.ag-cp-status-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin: 0;

  .ag-dot { align-self: center; }
  strong { font-weight: 600; }
}

.ag-cp-sentence { color: var(--ag-muted); }

.ag-cp-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.ag-cp-sec {
  padding: 16px 0;
  border-bottom: 1px solid var(--ag-line);

  h3 {
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 600;
    line-height: 20px;
    outline: none;

    .ag-meta { margin-left: 6px; font-weight: 400; }
  }

  h4 {
    margin: 10px 0 2px;
    color: var(--ag-muted);
    font-size: 12px;
    font-weight: 600;
    line-height: 16px;
  }
}

.ag-cp-props { margin: 0; }

.ag-cp-objs,
.ag-cp-gates,
.ag-cp-sources,
.ag-cp-audit,
.ag-cp-quota {
  margin: 0;
  padding: 0;
  list-style: none;
}

.ag-cp-note { margin: 8px 0 0; }

.ag-cp-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;

  th, td {
    padding: 4px 6px;
    border-bottom: 1px solid var(--ag-line);
    text-align: left;
  }

  th { color: var(--ag-muted); font-weight: 600; }
  .num { text-align: right; }
}

.ag-cp-tenant { margin-top: 8px; }

.ag-cp-tenant-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 2px;

  .ag-mono { color: var(--ag-ink); }
}

.ag-cp-quota li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 56px minmax(84px, auto);
  gap: 10px;
  align-items: center;
  padding: 3px 0;
  font-size: 12px;

  .num { text-align: right; }
}

.ag-cp-near { font-weight: 600; }

.ag-cp-audit li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
  padding: 4px 0;
  border-bottom: 1px solid var(--ag-line);
  font-size: 12px;
}

.ag-cp-fold {
  summary {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    list-style: none;
    cursor: pointer;

    &::-webkit-details-marker { display: none; }

    h3 { margin: 0; }
  }

  &[open] .ag-cp-chev { transform: rotate(90deg); }
}

.ag-cp-chev {
  display: inline-block;
  width: 10px;
  color: var(--ag-muted);
}

.ag-cp-pick {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0;

  select.ag-cp-select {
    flex: 1;
    min-height: 0;
    padding: 0 8px;
    height: 28px;
    border: 1px solid var(--ag-line);
    border-radius: 6px;
    background: var(--ag-card);
    color: var(--ag-ink);
    font-size: 12px;
  }
}

.ag-cp-yaml {
  max-height: 360px;
  margin: 0;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--ag-line);
  border-radius: 6px;
  background: var(--ag-canvas);
  font-size: 12px;
  line-height: 18px;
}
</style>
