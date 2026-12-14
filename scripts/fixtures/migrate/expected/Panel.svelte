<script>
  export let open = false
  export let color = "warning"
  const tone = "surface-1"
</script>

<div class="collapsible" class:collapsible-when-open={open} class:surface-soft={!open}>
  {#each [1, 2, 3] as n}
    <input type="radio" class="rating-item rate-{color} mask mask-shape-star" aria-label={n} />
  {/each}
  {#if open}
    <p class="text-muted {open ? 'surface-strong' : ''}">Open</p>
  {:else}
    <p class="para-3xl">Closed</p>
  {/if}
</div>

<style>
  :global(.surface-soft) { border-radius: 1rem; }
</style>
