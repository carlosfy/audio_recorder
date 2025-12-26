let isRecording: boolean = false;
let audioChunks: Blob[] = [];
let mediaRecorder: MediaRecorder | null = null;
let audioUrl: string | null = null;
let animationId: number | null = null;

const audioConstraints: MediaTrackConstraints = {
  sampleRate: { ideal: 44100 },
  sampleSize: { ideal: 16 },
  channelCount: { ideal: 1 },
  echoCancellation: false, // Disable to get closer to raw
  noiseSuppression: false,
  autoGainControl: false,
};

const mediaStreamConstraints: MediaStreamConstraints = {
  audio: audioConstraints,
};

const mimeType = "audio/webm;codecs=opus";

const mediaRecorderOptions: MediaRecorderOptions = {
  mimeType,
};

const audio_chunk_duration_ms = 500;

let audioStream: MediaStream | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let audioTrack: MediaStreamTrack | null = null;
let audioTrackSettings: MediaTrackSettings | null = null;

const audioContext: AudioContext = new globalThis.AudioContext();

const analyser: AnalyserNode = audioContext.createAnalyser();
analyser.fftSize = 4096;
analyser.smoothingTimeConstant = 0.75;

const timeArray: Uint8Array<ArrayBuffer> = new Uint8Array(4096);

const instructionsEl = document.getElementById(
  "instructions"
) as HTMLParagraphElement;
const visualizerContainerEl = document.getElementById(
  "visualizer-container"
) as HTMLDivElement;
const waveformCanvasEl = document.getElementById(
  "waveform-canvas"
) as HTMLCanvasElement;
const recordingStatusEl = document.getElementById(
  "recording-status"
) as HTMLParagraphElement;
const audioContainerEl = document.getElementById(
  "audio-container"
) as HTMLDivElement;
const downloadLinkEl = document.getElementById(
  "download-link"
) as HTMLAnchorElement;

function resizeCanvas() {
  if (waveformCanvasEl) {
    const rect = waveformCanvasEl.getBoundingClientRect();
    waveformCanvasEl.width = rect.width * globalThis.devicePixelRatio;
    waveformCanvasEl.height = rect.height * globalThis.devicePixelRatio;
  }
}

function clearWaveform() {
  if (!waveformCanvasEl) return;
  const ctx = waveformCanvasEl.getContext("2d") as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, waveformCanvasEl.width, waveformCanvasEl.height);
}

function visualize() {
  if (!isRecording || !analyser) return;

  const bufferLength: number = analyser.fftSize;
  analyser.getByteTimeDomainData(timeArray);

  if (!waveformCanvasEl) return;

  const ctx: CanvasRenderingContext2D = waveformCanvasEl.getContext(
    "2d"
  ) as CanvasRenderingContext2D;
  const width: number = waveformCanvasEl.width;
  const height: number = waveformCanvasEl.height;

  ctx.clearRect(0, 0, width, height);

  ctx.lineWidth = 4;
  ctx.strokeStyle = "#00ff88";
  ctx.beginPath();

  const sliceWidth: number = width / bufferLength;
  let x: number = 0;

  for (let i = 0; i < bufferLength; i++) {
    const v: number = timeArray[i] / 128.0;
    const y: number = (v * height) / 2;

    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
    x += sliceWidth;
  }

  ctx.lineTo(width, height / 2);
  ctx.stroke();

  animationId = requestAnimationFrame(visualize);
}

async function startPushToTalk() {
  if (isRecording || !audioStream || !audioTrack) return;

  try {
    await audioContext.resume();
    audioTrack.enabled = true;
    resizeCanvas();

    resizeCanvas();

    mediaRecorder = new MediaRecorder(audioStream, mediaRecorderOptions);
    audioChunks = [];

    // Add this handler
    mediaRecorder.onstart = () => {
      if (mediaRecorder) {
        console.log("Recorder MIME type (with codec):", mediaRecorder.mimeType); // Now populated, e.g., 'audio/webm;codecs=opus'
      }
    };

    mediaRecorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) {
        // Low-level byte access: Read Blob as ArrayBuffer and log bytes (for inspection)
        event.data.arrayBuffer().then((buffer: ArrayBuffer) => {
          const byteView: Uint8Array = new Uint8Array(buffer);
          console.log("Audio chunk bytes:", byteView); // Inspect in console (e.g., first 10 bytes: byteView.slice(0,10))
          // Optional: Display in UI (e.g., hex dump)
          // const hex = Array.from(byteView)
          //   .map((b) => b.toString(16).padStart(2, "0"))
          //   .join(" ");
          // recordingStatusEl.innerText += `\nChunk hex: ${hex.slice(0, 50)}...`; // Truncated for brevity
        });
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      const audioBlob: Blob = new Blob(audioChunks, { type: "audio/webm" });
      audioUrl = URL.createObjectURL(audioBlob);

      // Create/update audio element
      let audioEl: HTMLAudioElement | null =
        audioContainerEl.querySelector("audio");
      if (!audioEl) {
        audioEl = document.createElement("audio");
        audioEl.controls = true;
        audioContainerEl.appendChild(audioEl);
      }
      audioEl.src = audioUrl;

      downloadLinkEl.href = audioUrl;
      downloadLinkEl.style.display = "block";

      recordingStatusEl.innerText =
        "Recording finished – ready to play/download!";
    };

    mediaRecorder.start(audio_chunk_duration_ms);
    isRecording = true;

    recordingStatusEl.innerText = "Recording...";
    instructionsEl.innerText = "🔴 HOLDING SPACE – RECORDING...";
    instructionsEl.classList.add("holding");
    visualizerContainerEl.classList.add("recording");
    visualize();
  } catch (error) {
    console.error("Mic error:", error);
    recordingStatusEl.innerText = "Error: Could not access microphone.";
  }
}

function stopPushToTalk() {
  if (!isRecording || !mediaRecorder) return;

  mediaRecorder.stop();
  isRecording = false;

  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  clearWaveform();

  if (audioContext) {
    audioContext.suspend();
  }

  if (audioTrack) {
    audioTrack.enabled = false;
  }

  instructionsEl.innerText = "Hold down the SPACEBAR to record";
  instructionsEl.classList.remove("holding");
  visualizerContainerEl.classList.remove("recording");
}

async function init() {
  try {
    audioStream = await navigator.mediaDevices.getUserMedia(
      mediaStreamConstraints
    );

    audioTrack = audioStream.getAudioTracks()[0];
    audioTrackSettings = audioTrack.getSettings();
    const { sampleRate, sampleSize, channelCount } = audioTrackSettings;
    console.log("Actual sampleRate:", sampleRate);
    console.log("Actual sampleSize:", sampleSize);
    console.log("Actual channelCount:", channelCount);

    source = audioContext.createMediaStreamSource(audioStream);
    source.connect(analyser);

    await audioContext.suspend(); // Start suspended to save resources initially
    audioTrack.enabled = false;
  } catch (error) {
    console.error("Init error:", error);
    recordingStatusEl.innerText = "Error: Could not access microphone.";
  }

  // Initialization
  resizeCanvas();
  clearWaveform();
}

globalThis.addEventListener("resize", resizeCanvas);

globalThis.addEventListener("keydown", (e: KeyboardEvent) => {
  if (e.code === "Space" && !isRecording) {
    e.preventDefault();
    startPushToTalk();
  }
});

globalThis.addEventListener("keyup", (e: KeyboardEvent) => {
  if (e.code === "Space" && isRecording) {
    e.preventDefault();
    stopPushToTalk();
  }
});

globalThis.addEventListener("blur", () => {
  if (isRecording) stopPushToTalk();
});

init();
