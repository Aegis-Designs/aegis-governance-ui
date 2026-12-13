<script>
/**
 * The root of every 0.5.0 surface (page and dashboard card). It carries the
 * --ag-* tokens from styles/ag.scss, the focus ring, the reduced-motion rule
 * and the size container the peek panel's layout queries.
 */
export default { name: 'AgRoot' };
</script>

<template>
  <div class="ag-root">
    <slot />
  </div>
</template>

<style lang="scss" src="../styles/ag.scss"></style>
