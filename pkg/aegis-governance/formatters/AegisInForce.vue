<script>
import InForceChip from '../components/InForceChip.vue';
import { deriveChip } from '../utils/chip';
import { commitFor } from '../utils/fleet';
import { COPY } from '../utils/copy';
import { rowsFor } from '../utils/ledger';
import { controlsFor, listFor, typeState } from '../utils/source';
import { isEdited } from '../utils/drift';
import { CONTROLS_PAGE, PRODUCT, STORE, TYPES } from '../types';

const LIVE = { live: true };

/**
 * The "In force" column on the ClusterAdmissionPolicy, ClusterAdmissionPolicyGroup
 * and AgentgatewayPolicy lists. It reads only what the prefetch panel loaded, and
 * always from the live cluster store: the rows on a list page are live objects.
 */
export default {
  name: 'AegisInForce',

  components: { InForceChip },

  props: {
    value: { type: [Object, String], default: null },
    row:   { type: Object, required: true },
    col:   { type: Object, default: () => ({}) },
  },

  computed: {
    type() {
      return this.row?.type;
    },
    edited() {
      const drift = this.$store.getters[`${ STORE }/driftState`];

      return !!drift && isEdited(drift, this.type, this.row);
    },
    chip() {
      const chip = deriveChip(this.type, this.row, typeState(this.$store, this.type, LIVE));

      if (!this.edited) {
        return chip;
      }

      return {
        ...chip,
        tone:  chip.tone === 'error' ? 'error' : 'warn',
        text:  `${ chip.text } · ${ COPY.strip.edited.toLowerCase() }`,
        facts: [...chip.facts, {
          label: COPY.strip.title, value: COPY.strip.specDiffers, tone: 'warn'
        }],
      };
    },
    rows() {
      const { doc } = controlsFor(this.$store, LIVE);

      return doc ? rowsFor(doc, this.type, this.row) : [];
    },
    commitText() {
      const bundles = listFor(this.$store, TYPES.BUNDLE, LIVE) || [];
      const repos = listFor(this.$store, TYPES.GIT_REPO, LIVE) || [];
      const src = commitFor(this.row, bundles, repos);

      if (src.via === 'bundle') {
        return COPY.commitFrom.bundle(src.bundle, src.commit.slice(0, 7));
      }
      if (src.via === 'gitrepo') {
        return COPY.commitFrom.gitrepo(src.repo, src.commit.slice(0, 7));
      }

      return COPY.commitFrom.none;
    },
  },

  methods: {
    ledgerTo(rowId) {
      return {
        name:   `c-cluster-${ PRODUCT }-${ CONTROLS_PAGE }`,
        params: {
          cluster: this.$route?.params?.cluster, product: PRODUCT, id: rowId
        },
      };
    },
  },
};
</script>

<template>
  <InForceChip
    :chip="chip"
    :rows="rows"
    :commit-text="commitText"
    :ledger-to="ledgerTo"
  />
</template>
