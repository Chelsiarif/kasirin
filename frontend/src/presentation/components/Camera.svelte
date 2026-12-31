<script lang="ts">
  import { cameraError, createDetector } from '../../data/scanner/camera.ts';
  import Modal from './Modal.svelte';

  /** onscan mengembalikan teks umpan balik untuk ditampilkan di bawah bidikan. */
  let { onscan, onclose }: { onscan: (code: string) => string; onclose: () => void } = $props();

  let status = $state('Membuka kamera...');
  let failed = $state(false);

  function start(video: HTMLVideoElement) {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const seen = { code: '', at: 0 };

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.srcObject = stream;
        await video.play();
        const detector = await createDetector();
        status = 'Arahkan barcode ke dalam bingkai';
        const loop = async () => {
          if (stopped) return;
          const [hit] = await detector.detect(video).catch(() => []);
          if (hit && !stopped) {
            const now = Date.now();
            // Barang yang masih di depan kamera tidak dihitung berulang.
            if (hit.rawValue !== seen.code || now - seen.at > 1500) status = onscan(hit.rawValue);
            seen.code = hit.rawValue;
            seen.at = now;
          }
          timer = setTimeout(loop, 150);
        };
        void loop();
      } catch (error) {
        failed = true;
        status = cameraError(error);
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }
</script>

<Modal title="Scan dengan kamera" {onclose}>
  <div class="stack">
    <div class="viewfinder">
      <video muted playsinline {@attach start}></video>
      <div class="frame" aria-hidden="true"></div>
    </div>
    <p class={{ error: failed }} role="status">{status}</p>
    <button type="button" class="primary" onclick={onclose}>Selesai</button>
  </div>
</Modal>

<style>
  .viewfinder { position: relative; overflow: hidden; aspect-ratio: 4 / 3; border-radius: var(--radius); background: var(--navy); }
  video { width: 100%; height: 100%; object-fit: cover; }
  .frame { position: absolute; inset: 28% 12%; border: 2px solid #fff; border-radius: 10px; box-shadow: 0 0 0 100vmax rgb(15 23 42 / 0.45); }
</style>
