import QRCode from "qrcode";
import jsQR from "jsqr";
export async function paint(canvas, text) {
  const side = QRCode.create(text, { errorCorrectionLevel: "M" }).modules.size;
  await QRCode.toCanvas(canvas, text, {
    errorCorrectionLevel: "M",
    margin: 4,
    scale: Math.max(5, Math.floor(880 / (side + 8))),
  });
  // Keep full resolution for decoding and download, let CSS size the preview.
  canvas.style.removeProperty("width");
  canvas.style.removeProperty("height");
}
export function decode(canvas) {
  const { width, height } = canvas;
  const pixels = canvas
    .getContext("2d", { willReadFrequently: true })
    .getImageData(0, 0, width, height);
  return jsQR(pixels.data, width, height, { inversionAttempts: "dontInvert" })
    ?.data;
}
const practicePrefix = "PRACTICE:";
export function paintPractice(canvas, packet) {
  return paint(canvas, practicePrefix + packet);
}
export function decodePractice(canvas) {
  const data = decode(canvas);
  if (!data?.startsWith(practicePrefix))
    throw Error("Unreadable practice code");
  return data.slice(practicePrefix.length);
}
export function capture(img) {
  const w = img.videoWidth || img.width,
    h = img.videoHeight || img.height;
  if (!w || !h) return;
  const canvas = document.createElement("canvas");
  const m = Math.min(1, 1150 / Math.max(w, h));
  canvas.width = w * m;
  canvas.height = h * m;
  canvas
    .getContext("2d", { willReadFrequently: true })
    .drawImage(img, 0, 0, canvas.width, canvas.height);
  return decode(canvas);
}
export async function scan(onPacket, fail) {
  const v = document.querySelector("#camera");
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
    audio: false,
  });
  let timer;
  const stop = () => {
    clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
  };
  if (!v?.isConnected || !v.closest("dialog")?.open) {
    stop();
    return stop;
  }
  v.srcObject = stream;
  try {
    await v.play();
  } catch {
    stop();
    throw Error("Camera could not start");
  }
  function read() {
    try {
      if (!v.isConnected) {
        stop();
        return;
      }
      const data = capture(v);
      if (data) {
        stop();
        onPacket(data);
        return;
      }
      timer = setTimeout(read, 215);
    } catch {
      stop();
      fail("Camera unavailable. Try a QR photo.");
    }
  }
  read();
  return stop;
}
