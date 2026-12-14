<template>
  <section :class="['collapsible', { 'collapsible-when-open': open }]" class="surface-soft">
    <table class="table table-zebra"></table>
    <span :class="open ? 'badge badge-pill' : 'badge'">{{ open ? 'surface-1' : '' }}</span>
    <div class="rating"><input v-for="n in 3" :key="n" type="radio" :class="`rating-item rate-${color} mask mask-shape-star`" :aria-label="n"></div>
  </section>
</template>

<script setup>
import { computed } from "vue"
const props = defineProps({ open: Boolean, color: String })
const state = computed(() => (props.open ? "toc-link-active" : ""))
</script>

<style scoped>
.collapsible { --collapsible-peek-height: 4rem; }
.surface-soft { padding: 1rem; }
</style>
