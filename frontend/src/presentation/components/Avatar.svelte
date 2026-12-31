<script lang="ts">
  let { name, size = 40 }: { name: string; size?: number } = $props();
  const initials = $derived(name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?');
</script>

<span class="avatar" style="--size: {size}px" aria-hidden="true">{initials}</span>
