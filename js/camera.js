// Live camera: one stream shared by the mirror and capture.
let stream = null;
let current = null;

export function videoEl() { return document.getElementById("mirror"); }

export async function startCamera(facing = "user") {
  if (stream && current === facing && stream.getVideoTracks().some((t) => t.readyState === "live")) return stream;
  stopCamera();
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error("This browser cannot use the camera."), { name: "Unsupported" });
  }
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } },
    audio: false,
  });
  current = facing;
  const v = videoEl();
  v.srcObject = stream;
  await v.play().catch(() => {});
  if (!v.videoWidth) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
  stream.getVideoTracks()[0].addEventListener("ended", () => { stream = null; current = null; });
  return stream;
}

export function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; current = null;
}

export function cameraLive() {
  return !!stream && stream.getVideoTracks().some((t) => t.readyState === "live");
}

/* grab the current frame as a canvas, optionally mirrored */
export function grabFrame(mirror) {
  const v = videoEl();
  const c = document.createElement("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  const ctx = c.getContext("2d");
  if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(v, 0, 0);
  return c;
}

/* user-facing explanation for a getUserMedia failure */
export function describeCameraError(e) {
  switch (e?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return { title: "The camera is off", body: "Safari was not allowed to use the camera. Tap Try again and choose Allow. If no question appears, open the iPad's Settings › Apps › Safari › Camera and choose Allow, then come back." };
    case "NotFoundError":
    case "OverconstrainedError":
      return { title: "No camera found", body: "This device did not offer a camera. Try switching between the front and back camera in the host settings." };
    case "NotReadableError":
    case "AbortError":
      return { title: "The camera is busy", body: "Another app may be using the camera. Close it, then tap Try again." };
    case "Unsupported":
      return { title: "Camera not available", body: "Open the booth in Safari over https to use the camera." };
    default:
      return { title: "The camera stopped", body: `Something went wrong starting the camera (${e?.name || "error"}). Tap Try again.` };
  }
}
