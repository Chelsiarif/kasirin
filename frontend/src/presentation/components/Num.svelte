<script lang="ts">
  // Input angka bulat dengan pemisah ribuan; keypad angka di HP.
  import { angka, digits } from '../format.ts';

  let { value = $bindable(0), ...rest }: { value?: number; [key: string]: unknown } = $props();

  function oninput(e: Event & { currentTarget: HTMLInputElement }) {
    value = digits(e.currentTarget.value);
    e.currentTarget.value = value ? angka(value) : '';
  }
</script>

<input type="text" inputmode="numeric" autocomplete="off" value={value ? angka(value) : ''} {oninput} {...rest} />
