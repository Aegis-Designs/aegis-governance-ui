<script>
import FactoryCard from '../components/FactoryCard.vue';
import ToneGlyph from '../components/ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { resolveAll } from '../utils/ledger';
import { controlsFor, listFor, typeState } from '../utils/source';
import {
  byLane, factoryCards, factoryFor, FACTORY_TYPES, STATIONS
} from '../utils/factory';
import { TONES } from '../utils/posture';
import { EXTRA_TYPES, LOCAL_CLUSTER, STORE, TYPES } from '../types';

/** How often the page re-reads the clock for preview expiry, in ms. */
const TICK_MS = 60000;

/**
 * AI Governance > Software Factory (0.4.0). Nine lanes, Intake to Govern, and
 * one card per change record from the change map (ConfigMap
 * aegis-factory-changes, generated from factory/changes/ in Git). Each card
 * sits in the lane of the station it has reached and shows all nine readings.
 *
 * Reads only: the change map and the control map by id (cluster/find), and the
 * GitRepo, Bundle and k3k Cluster lists (cluster/findAll), each a Steve watch.
 * Two stations are not built in the lab yet; they show as dashed "planned"
 * boxes in their lanes.
 */
export default {
  name: 'AegisFactory',

  components: { FactoryCard, ToneGlyph },

  data() {
    return {
      copy: COPY, stations: STATIONS, tones: TONES, now: Date.now(), timer: null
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
      return !this.fixtureMode && this.clusterId && this.clusterId !== LOCAL_CLUSTER;
    },
    mapStatus() {
      return factoryFor(this.$store);
    },
    doc() {
      return this.mapStatus.doc;
    },
    controls() {
      return controlsFor(this.$store).doc;
    },
    rows() {
      return this.controls ? resolveAll(this.controls, (t) => listFor(this.$store, t), (t) => typeState(this.$store, t)) : null;
    },
    live() {
      const s = this.$store;

      return {
        gitRepos:     listFor(s, TYPES.GIT_REPO),
        gitRepoState: typeState(s, TYPES.GIT_REPO),
        bundles:      listFor(s, TYPES.BUNDLE),
        bundleState:  typeState(s, TYPES.BUNDLE),
        clusters:     listFor(s, TYPES.K3K_CLUSTER),
        clusterState: typeState(s, TYPES.K3K_CLUSTER),
        rows:         this.rows,
        now:          this.now,
      };
    },
    cards() {
      return this.doc ? factoryCards(this.doc, this.live) : [];
    },
    lanes() {
      return byLane(this.cards);
    },
    pin() {
      return this.doc?.source?.commit || '';
    },
  },

  mounted() {
    this.$store.dispatch(`${ STORE }/prefetch`, {
      types: [...new Set([...FACTORY_TYPES, ...EXTRA_TYPES])], allowFixtureSwitch: true, controls: true, factory: true
    });
    this.timer = setInterval(() => {
      this.now = Date.now();
    }, TICK_MS);
  },

  beforeUnmount() {
    clearInterval(this.timer);
  },
};
</script>

<template>
  <div class="aegis-factory">
    <header class="aegis-factory-head">
      <div>
        <div class="aegis-crumb">
          {{ copy.ledger.product }}
        </div>
        <h1 class="m-0">
          {{ copy.factory.title }}
        </h1>
      </div>
      <div
        v-if="doc"
        class="aegis-factory-src"
      >
        <span>{{ copy.factory.mapFrom(doc.source.path, pin.slice(0, 7)) }}</span>
        <span class="text-muted aegis-factory-count">{{ copy.factory.count(doc.changes.length) }}</span>
      </div>
    </header>

    <div
      v-if="fixtureMode"
      class="banner warning aegis-banner"
      data-testid="aegis-fixture-banner"
    >
      {{ copy.factory.fixtureBanner }}
    </div>
    <div
      v-if="notLocal"
      class="banner info aegis-banner"
      data-testid="aegis-fx-notlocal"
    >
      {{ copy.factory.notLocal }}
    </div>
    <div
      v-if="!doc"
      class="banner warning aegis-banner"
      data-testid="aegis-fx-nomap"
    >
      {{ copy.factory.map.status(mapStatus.state) }}
    </div>

    <template v-else>
      <p class="aegis-factory-intro text-muted">
        {{ copy.factory.intro }}
        <span v-if="!controls">{{ copy.factory.map.ledgerNote }}</span>
      </p>
      <ul
        class="aegis-factory-legend"
        :aria-label="copy.ledger.legend"
      >
        <li
          v-for="t in tones"
          :key="t"
        >
          <ToneGlyph :tone="t" />
          {{ copy.posture.toneName[t] }}
        </li>
      </ul>
      <p
        v-if="!doc.changes.length"
        class="text-muted"
        data-testid="aegis-fx-empty"
      >
        {{ copy.factory.empty }}
      </p>

      <div
        class="aegis-board"
        data-testid="aegis-fx-board"
      >
        <section
          v-for="s in stations"
          :key="s"
          class="aegis-lane"
          :aria-labelledby="`aegis-lane-${ s }`"
          :data-testid="`aegis-fx-lane-${ s }`"
        >
          <h2
            :id="`aegis-lane-${ s }`"
            class="aegis-lane-title"
          >
            {{ copy.factory.stations[s] }} <span class="aegis-lane-n">{{ lanes[s].length }}</span>
          </h2>
          <p class="aegis-lane-reads text-muted">
            {{ copy.factory.reads[s] }}
          </p>
          <FactoryCard
            v-for="c in lanes[s]"
            :key="c.change.id"
            :card="c"
            :doc="doc"
            :cluster="clusterId || 'local'"
          />
          <p
            v-if="!lanes[s].length"
            class="aegis-lane-empty text-muted"
          >
            {{ copy.factory.emptyLane }}
          </p>
          <div
            v-if="copy.factory.plannedBoxes[s]"
            class="aegis-planned"
            :data-testid="`aegis-fx-planned-${ s }`"
          >
            <span class="aegis-planned-tag">{{ copy.factory.planned }}</span>
            <strong>{{ copy.factory.plannedBoxes[s].title }}</strong>
            <span class="text-muted">{{ copy.factory.plannedBoxes[s].note }}</span>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.aegis-factory {
  padding-bottom: 40px;
  font-size: 14px;
}

.aegis-factory-head {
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

.aegis-factory-src {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;
}

.aegis-factory-count {
  font-family: Lato, 'Helvetica Neue', Arial, sans-serif;
}

.aegis-banner { margin: 8px 0; }

.aegis-factory-intro {
  max-width: 900px;
  margin: 0 0 8px;
}

.aegis-factory-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
  font-size: 13px;

  li { display: inline-flex; align-items: center; gap: 6px; }
}

.aegis-board {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(210px, 1fr);
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 8px;
  align-items: start;
}

.aegis-lane {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 160px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--box-bg, var(--body-bg));
}

.aegis-lane-title {
  display: flex;
  justify-content: space-between;
  margin: 0;
  font-size: 15px;
}

.aegis-lane-n {
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 14px;
}

.aegis-lane-reads {
  margin: 0;
  font-size: 12px;
  line-height: 1.3;
}

.aegis-lane-empty {
  margin: 0;
  font-size: 13px;
}

.aegis-planned {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px dashed var(--muted);
  border-radius: 4px;
  font-size: 13px;
}

.aegis-planned-tag {
  align-self: flex-start;
  padding: 0 6px;
  border: 1px dashed var(--muted);
  border-radius: 8px;
  color: var(--muted);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
</style>
