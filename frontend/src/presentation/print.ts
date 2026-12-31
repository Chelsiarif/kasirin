/** Cetak salinan sebuah elemen lewat dialog cetak browser (thermal 58/80 mm atau label). */
export function printNode(node: Element, size: string) {
  const root = document.getElementById('print')!;
  root.dataset.size = size;
  root.replaceChildren(node.cloneNode(true));
  window.print();
}

export const printerWidth = () => localStorage.getItem('printer') ?? '58';
