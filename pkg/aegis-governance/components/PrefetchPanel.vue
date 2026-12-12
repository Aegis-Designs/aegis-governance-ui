<script>
import { STORE, TYPES } from '../types';
import { observeTypes } from '../utils/source';

/**
 * Invisible RESOURCE_LIST panel, the Kubewarden pattern: load what the column
 * needs once per list page instead of once per row, and start the session
 * timeline for the listed type.
 */
export default {
  name: 'AegisPrefetchPanel',

  computed: {
    listedType() {
      return this.$route?.params?.resource;
    },
  },

  mounted() {
    const types = [this.listedType, TYPES.GIT_REPO, TYPES.BUNDLE].filter(Boolean);

    // Live always: list pages show live objects, so the column never reads fixtures.
    // Watchers first, synchronously, so Vue stops them when the page unmounts.
    observeTypes(this, types.filter((t) => t !== TYPES.BUNDLE), { live: true });
    this.$store.dispatch(`${ STORE }/prefetch`, {
      types, live: true, controls: true
    });
  },
};
</script>

<template>
  <span
    class="aegis-prefetch"
    aria-hidden="true"
  />
</template>

<style scoped>
.aegis-prefetch { display: none; }
</style>
