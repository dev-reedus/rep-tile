// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { scanQr } from "./qrScanner.ts";

// QR modules for https://gym.example.test, with a four-module quiet zone added below.
const rows = [
  "1111111011110010001111111",
  "1000001000011100001000001",
  "1011101001010101101011101",
  "1011101000110100001011101",
  "1011101000111010101011101",
  "1000001001010010001000001",
  "1111111010101010101111111",
  "0000000011001100100000000",
  "1101101001001000101000001",
  "0000100010100111010111110",
  "0001001001001101110101001",
  "1110100010000000101101111",
  "1100111001100001101100001",
  "1110100100101101100010010",
  "1111111111100111110011111",
  "1000110011101010111101101",
  "1001001100111100111110110",
  "0000000011110001100010110",
  "1111111001101100101010001",
  "1000001001010101100010001",
  "1011101011111011111110000",
  "1011101011001001101000011",
  "1011101000111110010011111",
  "1000001010010010000110111",
  "1111111011110000110001001",
];
const size = (rows.length + 8) * 5;
function frame() {
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const y = Math.floor(i / size / 5) - 4;
    const x = Math.floor((i % size) / 5) - 4;
    if (rows[y]?.[x] === "1") data.fill(0, i * 4, i * 4 + 3);
  }
  return { data };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function camera() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  const context = { drawImage: vi.fn(), getImageData: frame };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  const video = document.createElement("video");
  Object.defineProperties(video, {
    videoWidth: { value: size },
    videoHeight: { value: size },
    readyState: { value: 2 },
  });
  vi.spyOn(video, "play").mockResolvedValue(undefined);
  const finish = vi.fn();
  return { video, stream, getUserMedia, finish, track };
}
it("decodes a camera frame locally and releases the camera", async () => {
  const { video, finish, track, getUserMedia } = camera();
  scanQr(video, finish);
  await vi.waitFor(() => {
    expect(finish).toHaveBeenCalledWith("https://gym.example.test");
  });
  expect(getUserMedia).toHaveBeenCalledWith(
    expect.objectContaining({ audio: false }),
  );
  expect(track.stop).toHaveBeenCalledTimes(1);
  expect(video.srcObject).toBeNull();
});
it("releases a camera granted after cancellation without delivering a result", async () => {
  const { video, finish, track, getUserMedia, stream } = camera();
  const pending = Promise.withResolvers<typeof stream>();
  getUserMedia.mockReturnValue(pending.promise);
  const cancel = scanQr(video, finish);
  await vi.waitFor(() => {
    expect(getUserMedia).toHaveBeenCalled();
  });
  cancel();
  pending.resolve(stream);
  await vi.waitFor(() => {
    expect(track.stop).toHaveBeenCalled();
  });
  expect(finish).not.toHaveBeenCalled();
});
it("reports camera denial without exposing device errors", async () => {
  const { video, finish, getUserMedia } = camera();
  getUserMedia.mockRejectedValue(new Error("denied"));
  scanQr(video, finish);
  await vi.waitFor(() => {
    expect(finish).toHaveBeenCalledWith(null);
  });
});
