<script>
/** One source line in the peek's Sources section: what was read, and from where or when. */
export default {
  name: 'AgSourceLine',

  props: {
    what: { type: String, required: true },
    note: { type: String, default: '' },
    href: { type: String, default: null },
  },
};
</script>

<template>
  <li class="ag-source">
    <a
      v-if="href"
      class="ag-source-what"
      :href="href"
      target="_blank"
      rel="noopener noreferrer nofollow"
    >{{ what }}</a>
    <span
      v-else
      class="ag-source-what"
    >{{ what }}</span>
    <span
      v-if="note"
      class="ag-source-note"
    >{{ note }}</span>
  </li>
</template>

<style lang="scss" scoped>
.ag-source {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  padding: 4px 0;
  font-size: 12px;
  line-height: 16px;
}

.ag-source-what {
  min-width: 0;
  font-family: var(--ag-mono);
  overflow-wrap: anywhere;
}

a.ag-source-what { color: var(--ag-accent); }

.ag-source-note { color: var(--ag-muted); }
</style>
