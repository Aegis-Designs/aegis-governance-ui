<script>
import ToneGlyph from './ToneGlyph.vue';
import { COPY } from '../utils/copy';

/**
 * Where the cluster's state came from: the synced commit of each fleet-local
 * GitRepo, how many fleet-local bundles are Ready, and the Kubewarden audit
 * totals. Audit counts are shown apart from the chips and never colour them.
 */
export default {
  name: 'AegisSyncPanel',

  components: { ToneGlyph },

  props: {
    repos:   { type: Array, required: true },
    bundles: { type: Object, required: true },
    /** auditTotals() or null when the reports did not load. */
    audit:   { type: Object, default: null },
  },

  data() {
    return { copy: COPY };
  },

  computed: {
    bundleFrac() {
      return this.bundles.total ? this.bundles.ready / this.bundles.total : 0;
    },
    auditFail() {
      const t = (this.audit?.fail || 0) + (this.audit?.pass || 0);

      return t ? this.audit.fail / t : 0;
    },
  },

  methods: {
    short(sha) {
      return sha ? sha.slice(0, 7) : COPY.ledger.noRepo;
    },
    tone(r) {
      return r.ready === true ? 'ok' : r.ready === false ? 'warn' : 'none';
    },
  },
};
</script>

<template>
  <section
    class="aegis-sync"
    data-testid="aegis-sync"
  >
    <h3 class="aegis-sync-title">
      {{ copy.sync.title }}
    </h3>
    <ul class="aegis-sync-repos">
      <li
        v-for="r in repos"
        :key="r.name"
        :data-testid="`aegis-repo-${ r.name }`"
        :class="`aegis-repo-${ tone(r) }`"
      >
        <ToneGlyph :tone="tone(r)" />
        <span class="aegis-repo-name">{{ r.name }}</span>
        <span class="aegis-repo-sha">@{{ short(r.commit) }}</span>
      </li>
    </ul>

    <div class="aegis-meter">
      <div class="aegis-meter-head">
        <span>{{ copy.sync.bundles }}</span>
        <strong data-testid="aegis-bundles">{{ bundles.ready }}/{{ bundles.total }}</strong>
      </div>
      <div
        class="aegis-meter-bar"
        aria-hidden="true"
      >
        <span
          class="aegis-meter-fill"
          :style="{ width: `${ bundleFrac * 100 }%` }"
        />
      </div>
    </div>

    <div
      v-if="audit"
      class="aegis-meter"
      data-testid="aegis-audit"
    >
      <div class="aegis-meter-head">
        <span>{{ copy.sync.audit }} <span class="text-muted">{{ copy.sync.auditIn(audit.reports) }}</span></span>
        <strong>{{ audit.fail }} fail · {{ audit.pass }} pass</strong>
      </div>
      <div
        class="aegis-meter-bar aegis-split"
        aria-hidden="true"
      >
        <span
          class="aegis-split-fail"
          :style="{ width: `${ auditFail * 100 }%` }"
        />
        <span class="aegis-split-pass" />
      </div>
      <p class="aegis-sync-note">
        {{ copy.sync.auditNote }}
      </p>
    </div>
    <p
      v-else
      class="aegis-sync-note"
    >
      {{ copy.sync.noAudit }}
    </p>
  </section>
</template>

<style lang="scss" scoped>
.aegis-sync-title {
  margin: 0 0 8px;
  font-size: 15px;
}

.aegis-sync-repos {
  margin: 0 0 14px;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 3px 0;
    font-size: 14px;
  }
}

.aegis-repo-name { flex: 1; overflow-wrap: anywhere; }
.aegis-repo-sha { font-family: 'Roboto Mono', Menlo, Consolas, monospace; color: var(--muted); }
.aegis-repo-warn .aegis-repo-sha { color: var(--body-text); }

.aegis-meter { margin-top: 12px; }

.aegis-meter-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 5px;
  font-size: 14px;

  strong { font-family: 'Roboto Mono', Menlo, Consolas, monospace; }
}

.aegis-meter-bar {
  display: flex;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--border);
}

.aegis-meter-fill { background: var(--success); }

.aegis-split { gap: 2px; background: transparent; }
.aegis-split-fail { background: var(--error); }
.aegis-split-pass { flex: 1; background: var(--success); }

.aegis-sync-note {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
