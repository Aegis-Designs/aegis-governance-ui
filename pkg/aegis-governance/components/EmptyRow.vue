<script>
/** What is missing, in words, inside a dashed outline. Used for "No data" and empty sections. */
export default {
  name: 'AgEmptyRow',

  props: { text: { type: String, required: true } },
};
</script>

<template>
  <p
    class="ag-empty"
    data-testid="ag-empty"
  >
    {{ text }}
    <slot />
  </p>
</template>

<style lang="scss" scoped>
.ag-empty { margin: 4px 0; }
</style>
