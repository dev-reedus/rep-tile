// Decode locally. Keep a single bounded frame and release the camera even if
// permission arrives after the sheet has closed.
export function scanQr(
  video: HTMLVideoElement,
  finish: (text: string | null) => void,
) {
  let stopped = false;
  const cancelled = () => stopped;
  let timer: number | undefined;
  let stream: MediaStream | undefined;
  function stop() {
    stopped = true;
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", visibility);
    stream?.getTracks().forEach((track) => {
      track.stop();
    });
    stream = undefined;
    video.srcObject = null;
  }
  function done(text: string | null) {
    if (cancelled()) return;
    stop();
    finish(text);
  }
  function visibility() {
    if (document.hidden) done(null);
  }
  async function start() {
    const { default: decode } = await import("jsqr");
    if (cancelled()) return;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      done(null);
      return;
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    });
    if (cancelled()) {
      stop();
      return;
    }
    stream.getVideoTracks()[0]?.addEventListener(
      "ended",
      () => {
        done(null);
      },
      { once: true },
    );
    video.srcObject = stream;
    await video.play();
    function read() {
      if (cancelled() || !context) return;
      try {
        const { videoWidth: w, videoHeight: h } = video;
        if (w && h && video.readyState >= 2) {
          const scale = Math.min(1, 720 / Math.max(w, h));
          const width = Math.round(w * scale);
          const height = Math.round(h * scale);
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          context.drawImage(video, 0, 0, width, height);
          const pixels = context.getImageData(0, 0, width, height);
          const qr = decode(pixels.data, width, height);
          if (qr) {
            done(qr.data);
            return;
          }
        }
        timer = window.setTimeout(read, 200);
      } catch {
        done(null);
      }
    }
    read();
  }
  document.addEventListener("visibilitychange", visibility);
  void start().catch(() => {
    done(null);
  });
  return stop;
}
