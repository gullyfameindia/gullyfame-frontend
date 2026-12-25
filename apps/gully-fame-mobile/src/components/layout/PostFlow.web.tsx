import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as DragEvent, type ReactNode, type RefObject } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useAppSelector } from "@/store/hooks";
import { cancelPosting, retryPosting } from "@/services/postingService";
import { validatePickedAsset } from "@/utils/fileValidation";
import { closeFlow, finishedFile, isFlowFile, setFlow, setResult, useFlow, type FlowEdits, type FlowSource } from "@/utils/webPostFlow.web";
import { convertVideo } from "@/utils/webConvert.web";
import { cropBox, grabFrames } from "@/utils/webFrames.web";
import { colors, font } from "@/theme/tokens";
import { goToTab } from "./tabNavigation";
import { useWindowWidth } from "./sideNav.web";

/** Shortest video the trim handles leave. */
const MIN_SECONDS = 1;
const STRIP_FRAMES = 8;
const GOLD = colors.accent;
/** The browser version of Switch has its own colour for the "on" dot. */
const WHITE_THUMB = { activeThumbColor: "#fff" } as object;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const label = (seconds: number) => (seconds < 60 ? `${Math.round(seconds)}s` : clock(seconds));

/** Web: the windows between choosing a video and the post screen (Crop, Edit), and Sharing after it. */
export default function PostFlow({ path, clips }: { path: string; clips: string }) {
  const { source, edits, step, sharing } = useFlow();

  // After a refresh the browser has let go of the chosen file, so the post screen has nothing to post.
  useEffect(() => {
    if (path !== "/upload/post" || !clips.includes('"blob:')) return;
    try {
      if (!isFlowFile(JSON.parse(clips)[0].uri)) router.replace("/(main)/home");
    } catch {
      // Not a clip list: the post screen shows its own empty state.
    }
  }, [path, clips]);

  if (sharing) return <Sharing />;
  if (!step || !source || !edits) return null;
  return <Editor key={source.uri} source={source} edits={edits} step={step} path={path} />;
}

function Editor({ source, edits, step, path }: { source: FlowSource; edits: FlowEdits; step: "crop" | "edit"; path: string }) {
  const { params } = useFlow();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const work = useRef<AbortController | null>(null);
  const change = (next: Partial<FlowEdits>) => {
    setError("");
    setFlow({ edits: { ...edits, ...next } });
  };

  useEffect(() => () => work.current?.abort(), []);

  const close = () =>
    Alert.alert("Discard this video?", "If you leave now, your changes won't be saved.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          closeFlow();
          if (path === "/upload/post") router.replace("/(main)/home");
        },
      },
    ]);

  const back = () => {
    if (progress !== null) {
      work.current?.abort();
      return;
    }
    if (step === "edit") setFlow({ step: "crop" });
    else close();
  };

  /** Makes the finished file (only when something was changed) and opens the post screen. */
  const finish = async () => {
    const control = new AbortController();
    work.current = control;
    setError("");
    setProgress(0);
    try {
      const crop = cropBox(source, edits);
      const trimmed = edits.trimStart > 0 || edits.trimEnd < source.duration;
      const cut = JSON.stringify([source.uri, crop, edits.trimStart, edits.trimEnd, edits.sound]);

      let fileUri = finishedFile(cut);
      if (!fileUri && !crop && !trimmed && edits.sound) fileUri = source.uri;
      if (!fileUri) {
        const original = await (await fetch(source.uri)).blob();
        const finished = await convertVideo(
          original,
          {
            ...(crop ? { crop } : {}),
            ...(trimmed ? { trim: { start: edits.trimStart, end: edits.trimEnd } } : {}),
            mute: !edits.sound,
            signal: control.signal,
          },
          setProgress
        );
        fileUri = URL.createObjectURL(finished);
      }
      // Without a cover the post still works: a frame of the video is used.
      const cover = edits.coverImage ?? (await grabFrames(source.uri, [edits.coverTime], 1280, crop).catch(() => []))[0];
      if (control.signal.aborted) return;

      setResult(fileUri, cover, cut);
      const clip = { id: `web-${Date.now()}`, uri: fileUri, duration: edits.trimEnd - edits.trimStart, type: "video", thumbnail: fileUri, speed: 1 };
      const next = { ...params, clips: JSON.stringify([clip]), mediaType: "video" };
      // Coming back from the post screen: it is still open underneath, with the caption already typed.
      if (path === "/upload/post") router.setParams(next);
      else router.push({ pathname: "/(main)/upload/post", params: next } as any);
      setFlow({ step: null });
    } catch {
      if (!control.signal.aborted) {
        setError("This browser can't make these changes to this video. Set crop, trim and sound back, or use the latest Chrome.");
      }
    } finally {
      setProgress(null);
    }
  };

  const busy = progress !== null;
  return (
    <Window
      title={step === "crop" ? "Crop" : "Edit"}
      width={step === "crop" ? 680 : 1020}
      onBack={back}
      onClose={close}
      next={{ label: "Next", onPress: () => (step === "crop" ? setFlow({ step: "edit" }) : void finish()), disabled: busy }}
    >
      {step === "crop" ? <Crop source={source} edits={edits} change={change} /> : <Edit source={source} edits={edits} change={change} />}
      {busy ? (
        <View style={styles.busy} testID="flow-busy">
          <ActivityIndicator size="large" color={GOLD} />
          <Text style={styles.busyText}>Preparing your video… {Math.round((progress ?? 0) * 100)}%</Text>
        </View>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </Window>
  );
}

type WindowProps = {
  title: string;
  width: number;
  onClose: () => void;
  onBack?: () => void;
  next?: { label: string; onPress: () => void; disabled: boolean };
  children: ReactNode;
};

/** The box in the middle of the page; it fills the page on small windows. */
function Window({ title, width, onClose, onBack, next, children }: WindowProps) {
  const small = useWindowWidth() < 768;
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    // Escape closes a question that is open on top first.
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[aria-modal="true"]') && closeRef.current();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  return (
    <View style={[styles.backdrop, small && styles.backdropSmall]} testID="web-post-flow">
      <View style={[styles.box, { maxWidth: width }, small && styles.boxSmall]}>
        <View style={styles.head}>
          <View style={styles.headSide}>
            {onBack ? (
              <Pressable style={styles.icon} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" testID="flow-back">
                <Ionicons name="arrow-back" size={24} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.title}>{title}</Text>
          <View style={[styles.headSide, styles.headRight]}>
            {next ? (
              <Pressable style={[styles.next, next.disabled && styles.dim]} onPress={next.onPress} disabled={next.disabled} accessibilityRole="button" testID="flow-next">
                <Text style={styles.nextText}>{next.label}</Text>
              </Pressable>
            ) : null}
            {small || !next ? (
              <Pressable style={styles.icon} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="flow-close">
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
        </View>
        {children}
      </View>
      {!small && next ? (
        <Pressable style={styles.closeCorner} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" testID="flow-close">
          <Ionicons name="close" size={30} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

type StageProps = {
  source: FlowSource;
  edits: FlowEdits;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Moves the crop when the picture is dragged. */
  onMove?: (x: number, y: number) => void;
  autoPlay?: boolean;
  muted: boolean;
  onPlaying?: (playing: boolean) => void;
  /** Moment to show before it is played. */
  startAt?: number;
  children?: ReactNode;
};

/** The video as it will look: the crop shape, with the chosen part of the picture inside it. */
function Stage({ source, edits, videoRef, onMove, autoPlay, muted, onPlaying, startAt, children }: StageProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const shape = source.width / source.height;
  const ratio = edits.ratio ?? shape;
  const width = Math.min(size.width, size.height * ratio);
  const height = width / ratio;
  // How far the picture sticks out of the frame, in screen pixels.
  const spareX = Math.max(0, height * shape - width);
  const spareY = Math.max(0, width / shape - height);
  const movable = !!onMove && (spareX > 1 || spareY > 1);

  const frame: CSSProperties = {
    position: "relative",
    width,
    height,
    overflow: "hidden",
    cursor: movable ? "grab" : undefined,
    touchAction: movable ? "none" : undefined,
  };

  return (
    <View style={styles.stage} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <div
        style={frame}
        data-testid="flow-frame"
        onPointerDown={(e) => {
          if (!movable) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { px: e.clientX, py: e.clientY, x: edits.x, y: edits.y };
        }}
        onPointerMove={(e) => {
          const from = drag.current;
          if (!from || !onMove) return;
          onMove(
            spareX > 1 ? clamp(from.x - (e.clientX - from.px) / spareX, 0, 1) : from.x,
            spareY > 1 ? clamp(from.y - (e.clientY - from.py) / spareY, 0, 1) : from.y
          );
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <video
          ref={videoRef}
          src={source.uri}
          playsInline
          autoPlay={autoPlay}
          loop={autoPlay}
          muted={muted}
          draggable={false}
          onLoadedMetadata={(e) => {
            if (startAt) e.currentTarget.currentTime = startAt;
          }}
          onPlay={() => onPlaying?.(true)}
          onPause={() => onPlaying?.(false)}
          style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `${edits.x * 100}% ${edits.y * 100}%`, display: "block" }}
        />
      </div>
      {children}
    </View>
  );
}

const SHAPES = [
  { label: "Original", ratio: null, icon: { width: 18, height: 18 } },
  { label: "1:1", ratio: 1, icon: { width: 18, height: 18 } },
  { label: "9:16", ratio: 9 / 16, icon: { width: 12, height: 20 } },
  { label: "16:9", ratio: 16 / 9, icon: { width: 20, height: 12 } },
];

type StepProps = { source: FlowSource; edits: FlowEdits; change: (next: Partial<FlowEdits>) => void };

function Crop({ source, edits, change }: StepProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [open, setOpen] = useState(true);
  const cropped = cropBox(source, edits) !== null;

  return (
    <Stage source={source} edits={edits} videoRef={videoRef} autoPlay muted onMove={(x, y) => change({ x, y })}>
      {cropped ? (
        <View style={styles.hint} pointerEvents="none">
          <Text style={styles.hintText}>Drag the video to move it</Text>
        </View>
      ) : null}
      <View style={styles.shapes} pointerEvents="box-none">
        {open ? (
          <View style={styles.shapeMenu}>
            {SHAPES.map((shape, i) => {
              const on = edits.ratio === shape.ratio;
              return (
                <Pressable
                  key={shape.label}
                  style={[styles.shape, i > 0 && styles.shapeLine]}
                  onPress={() => change({ ratio: shape.ratio, x: 0.5, y: 0.5 })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  testID={`flow-shape-${shape.label}`}
                >
                  <Text style={[styles.shapeText, on && styles.shapeOn]}>{shape.label}</Text>
                  {shape.ratio === null ? (
                    <Ionicons name="image-outline" size={20} color={on ? GOLD : colors.textMuted} />
                  ) : (
                    <View style={[shape.icon, styles.shapeIcon, on && styles.shapeIconOn]} />
                  )}
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <Pressable style={[styles.round, open && styles.roundOn]} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel="Choose the shape">
          <Ionicons name="crop" size={17} color={open ? colors.page : colors.text} />
        </Pressable>
      </View>
    </Stage>
  );
}

function Edit({ source, edits, change }: StepProps) {
  const small = useWindowWidth() < 768;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [frames, setFrames] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const { trimStart, trimEnd, coverTime, coverImage, sound } = edits;
  const { duration } = source;

  useEffect(() => {
    let alive = true;
    const times = Array.from({ length: STRIP_FRAMES }, (_, i) => ((i + 0.5) * duration) / STRIP_FRAMES);
    grabFrames(source.uri, times, 160, null)
      .then((list) => alive && setFrames(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [source.uri, duration]);

  // Plays only the part between the two trim handles.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playing) return;
    let id = 0;
    const watch = () => {
      if (video.currentTime >= trimEnd || video.currentTime < trimStart - 0.1) video.currentTime = trimStart;
      id = requestAnimationFrame(watch);
    };
    watch();
    return () => cancelAnimationFrame(id);
  }, [playing, trimStart, trimEnd]);

  const show = (time: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = time;
  };
  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) return video.pause();
    if (video.currentTime >= trimEnd || video.currentTime < trimStart || video.ended) video.currentTime = trimStart;
    video.play().catch(() => {});
  };

  const setCover = (time: number) => {
    // The very last moment has no picture to show.
    const at = clamp(time, 0, Math.max(0, duration - 0.05));
    change({ coverTime: at, coverImage: null });
    show(at);
  };
  const setStart = (time: number) => {
    const at = clamp(time, 0, Math.max(0, trimEnd - MIN_SECONDS));
    change({ trimStart: at });
    show(at);
  };
  const setEnd = (time: number) => {
    const at = clamp(time, Math.min(duration, trimStart + MIN_SECONDS), duration);
    change({ trimEnd: at });
    show(Math.max(0, at - 0.05));
  };

  const chooseCover = async () => {
    setProblem("");
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1 });
    const asset = picked.canceled ? null : picked.assets?.[0];
    if (!asset) return;
    const invalid = validatePickedAsset(asset, ["image"]);
    if (invalid) setProblem(invalid);
    else change({ coverImage: asset.uri });
  };

  const strip = frames.map((frame, i) => <img key={i} src={frame} alt="" draggable={false} style={{ flex: 1, minWidth: 0, height: "100%", objectFit: "cover" }} />);
  const percent = (time: number) => `${(time / duration) * 100}%`;

  return (
    <View style={[styles.edit, small && styles.editSmall]}>
      <Stage source={source} edits={edits} videoRef={videoRef} muted={!sound} onPlaying={setPlaying} startAt={coverTime}>
        <Pressable style={styles.play} onPress={toggle} accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play"} testID="flow-play">
          {playing ? null : <Ionicons name="play" size={72} color="rgba(255,255,255,0.92)" />}
        </Pressable>
      </Stage>

      <ScrollView style={[styles.panel, small && styles.panelSmall]} contentContainerStyle={styles.panelInside}>
        <View style={styles.row}>
          <Text style={styles.heading}>Cover photo</Text>
          <Pressable onPress={chooseCover} accessibilityRole="button" testID="flow-cover-pick">
            <Text style={styles.link}>Select from computer</Text>
          </Pressable>
        </View>
        {coverImage ? (
          <View style={styles.cover}>
            <img src={coverImage} alt="Your cover" style={{ height: 110, maxWidth: "70%", objectFit: "contain", borderRadius: 8 }} />
            <Pressable onPress={() => change({ coverImage: null })} accessibilityRole="button" testID="flow-cover-remove">
              <Text style={styles.link}>Use a video frame</Text>
            </Pressable>
          </View>
        ) : (
          <Track height={92} onDrag={(f) => setCover(f * duration)} name="Cover frame" value={coverTime} max={duration} onStep={(by) => setCover(coverTime + by)} testID="flow-cover">
            {strip}
            <div style={{ ...coverMark, left: `calc(${percent(coverTime)} - ${(coverTime / duration) * 52}px)` }} />
          </Track>
        )}
        {problem ? <Text style={styles.problem}>{problem}</Text> : null}

        <View style={[styles.row, styles.gapTop]}>
          <Text style={styles.heading}>Trim</Text>
          <Text style={styles.time} testID="flow-trim-time">
            {clock(trimStart)} – {clock(trimEnd)} ({label(trimEnd - trimStart)})
          </Text>
        </View>
        <div style={{ position: "relative", height: 60, borderRadius: 8, backgroundColor: colors.page, userSelect: "none" }}>
          <div style={{ display: "flex", height: "100%", borderRadius: 8, overflow: "hidden" }}>{strip}</div>
          <div style={{ ...shade, left: 0, width: percent(trimStart) }} />
          <div style={{ ...shade, right: 0, width: percent(duration - trimEnd) }} />
          <div style={{ ...kept, left: percent(trimStart), width: percent(trimEnd - trimStart) }} />
          <Handle at={percent(trimStart)} side="start" value={trimStart} max={duration} onDrag={(f) => setStart(f * duration)} onStep={(by) => setStart(trimStart + by)} />
          <Handle at={percent(trimEnd)} side="end" value={trimEnd} max={duration} onDrag={(f) => setEnd(f * duration)} onStep={(by) => setEnd(trimEnd + by)} />
        </div>
        <View style={styles.row}>
          {[0, duration / 2, duration].map((t, i) => (
            <Text key={i} style={styles.time}>
              {label(t)}
            </Text>
          ))}
        </View>

        <View style={[styles.row, styles.gapTop]}>
          <Text style={styles.heading}>{sound ? "Sound on" : "Sound off"}</Text>
          <Switch value={sound} onValueChange={(on) => change({ sound: on })} trackColor={{ false: colors.line, true: GOLD }} thumbColor="#fff" {...WHITE_THUMB} accessibilityLabel="Sound" testID="flow-sound" />
        </View>
      </ScrollView>
    </View>
  );
}

const shade: CSSProperties = { position: "absolute", top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.7)", pointerEvents: "none" };
const kept: CSSProperties = { position: "absolute", top: 0, bottom: 0, boxSizing: "border-box", border: `2px solid ${GOLD}`, borderRadius: 8, pointerEvents: "none" };
const coverMark: CSSProperties = { position: "absolute", top: -3, bottom: -3, width: 52, boxSizing: "border-box", border: "3px solid #fff", borderRadius: 8, boxShadow: "0 2px 10px rgba(0,0,0,0.6)", pointerEvents: "none" };

/** Arrow keys move a slider by a fifth of a second (one second with Shift). */
const keyStep = (onStep: (by: number) => void) => (e: { key: string; shiftKey: boolean; preventDefault: () => void }) => {
  const way = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!way) return;
  e.preventDefault();
  onStep(way * (e.shiftKey ? 1 : 0.2));
};

type SliderProps = { value: number; max: number; onDrag: (fraction: number) => void; onStep: (by: number) => void };

/** A strip of frames; press or drag anywhere on it to choose a moment. */
function Track({ height, name, testID, value, max, onDrag, onStep, children }: SliderProps & { height: number; name: string; testID: string; children: ReactNode }) {
  const pick = (e: DragEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onDrag(clamp((e.clientX - box.left) / box.width, 0, 1));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={name}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      data-testid={testID}
      onKeyDown={keyStep(onStep)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
      style={{ position: "relative", height, borderRadius: 8, backgroundColor: colors.page, cursor: "pointer", touchAction: "none", userSelect: "none" }}
    >
      <div style={{ display: "flex", height: "100%", borderRadius: 8, overflow: "hidden" }}>{Array.isArray(children) ? children[0] : null}</div>
      {Array.isArray(children) ? children[1] : children}
    </div>
  );
}

function Handle({ at, side, value, max, onDrag, onStep }: SliderProps & { at: string; side: "start" | "end" }) {
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={side === "start" ? "Start of the video" : "End of the video"}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      data-testid={`flow-trim-${side}`}
      onKeyDown={keyStep(onStep)}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const box = e.currentTarget.parentElement!.getBoundingClientRect();
        onDrag(clamp((e.clientX - box.left) / box.width, 0, 1));
      }}
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: at,
        width: 14,
        marginLeft: side === "start" ? 0 : -14,
        borderRadius: side === "start" ? "8px 0 0 8px" : "0 8px 8px 0",
        backgroundColor: GOLD,
        cursor: "ew-resize",
        touchAction: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div style={{ width: 2, height: 18, borderRadius: 1, backgroundColor: colors.page }} />
    </div>
  );
}

/** After Share: how the upload is going. Closing it leaves the upload running, with the small banner. */
function Sharing() {
  const { phase, progress, mode, error, note } = useAppSelector((state) => state.posting);
  const [done, setDone] = useState(false);
  const draft = mode === "draft";
  const close = () => setFlow({ sharing: false });

  useEffect(() => {
    if (phase === "done") setDone(true);
    // Cancelled, or stopped with a message of its own.
    else if (phase === "idle" && !done) close();
  }, [phase, done]);

  const failed = phase === "failed";
  const title = done ? (draft ? "Draft saved" : "Reel shared") : failed ? (draft ? "Draft not saved" : "Not shared yet") : draft ? "Saving draft" : "Sharing";

  return (
    <Window title={title} width={560} onClose={close}>
      <View style={styles.sharing} testID="web-sharing">
        {done ? (
          <>
            <Ionicons name="checkmark-circle" size={96} color={GOLD} />
            <Text style={styles.sharingText}>{draft ? "Your draft has been saved." : "Your reel has been shared."}</Text>
            {draft ? null : (
              <Pressable
                style={styles.button}
                onPress={() => {
                  close();
                  goToTab("MyFame");
                }}
                accessibilityRole="button"
                testID="sharing-profile"
              >
                <Text style={styles.buttonText}>View on profile</Text>
              </Pressable>
            )}
          </>
        ) : failed ? (
          <>
            <Ionicons name="alert-circle-outline" size={88} color={colors.danger} />
            <Text style={styles.sharingText}>{error}</Text>
            <View style={styles.buttons}>
              <Pressable style={styles.button} onPress={() => retryPosting()} accessibilityRole="button">
                <Text style={styles.buttonText}>Retry</Text>
              </Pressable>
              <Pressable style={[styles.button, styles.buttonQuiet]} onPress={() => void cancelPosting()} accessibilityRole="button">
                <Text style={[styles.buttonText, styles.buttonQuietText]}>Cancel</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <ActivityIndicator size={88 as any} color={GOLD} />
            <Text style={styles.sharingPercent}>{progress}%</Text>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${progress}%` }]} />
            </View>
            <Text style={styles.time}>{note || "Keep this page open. You can close this window and carry on."}</Text>
          </>
        )}
      </View>
    </Window>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, padding: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.8)" },
  backdropSmall: { padding: 0 },
  box: { width: "100%", height: "100%", maxHeight: 740, borderRadius: 16, overflow: "hidden", backgroundColor: colors.card },
  boxSmall: { maxHeight: "100%", borderRadius: 0 },
  head: { height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.page },
  headSide: { flex: 1, flexDirection: "row", alignItems: "center" },
  headRight: { justifyContent: "flex-end", gap: 4 },
  title: { color: colors.text, fontSize: 16, fontFamily: font.bold },
  icon: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  next: { height: 34, paddingHorizontal: 18, borderRadius: 999, backgroundColor: GOLD, alignItems: "center", justifyContent: "center" },
  nextText: { color: colors.page, fontSize: 14, fontFamily: font.bold },
  dim: { opacity: 0.5 },
  closeCorner: { position: "absolute", top: 12, right: 16, padding: 6 },
  stage: { flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", backgroundColor: "#000", overflow: "hidden" },
  hint: { position: "absolute", top: 14, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.6)" },
  hintText: { color: "#fff", fontSize: 12, fontFamily: font.medium },
  shapes: { position: "absolute", left: 16, bottom: 16, gap: 12, alignItems: "flex-start" },
  shapeMenu: { width: 128, borderRadius: 10, backgroundColor: "rgba(23,16,10,0.88)", overflow: "hidden" },
  shape: { height: 46, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  shapeLine: { borderTopWidth: 1, borderTopColor: colors.line },
  shapeText: { color: colors.textMuted, fontSize: 14, fontFamily: font.semibold },
  shapeOn: { color: GOLD },
  shapeIcon: { borderWidth: 2, borderRadius: 4, borderColor: colors.textMuted },
  shapeIconOn: { borderColor: GOLD },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(23,16,10,0.88)" },
  roundOn: { backgroundColor: GOLD },
  edit: { flex: 1, minHeight: 0, flexDirection: "row" },
  editSmall: { flexDirection: "column" },
  play: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  panel: { flexGrow: 0, flexShrink: 0, flexBasis: 340, borderLeftWidth: 1, borderLeftColor: colors.line },
  panelSmall: { flexBasis: 370, maxHeight: "55%", borderLeftWidth: 0, borderTopWidth: 1, borderTopColor: colors.line },
  panelInside: { padding: 18, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  gapTop: { marginTop: 14 },
  heading: { color: colors.text, fontSize: 15, fontFamily: font.semibold },
  link: { color: GOLD, fontSize: 13, fontFamily: font.semibold },
  time: { color: colors.textMuted, fontSize: 12, fontFamily: font.regular, textAlign: "center" },
  cover: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  problem: { color: colors.danger, fontSize: 12, fontFamily: font.regular },
  busy: { position: "absolute", top: 52, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 16, backgroundColor: "rgba(0,0,0,0.75)" },
  busyText: { color: colors.text, fontSize: 15, fontFamily: font.medium },
  error: { padding: 12, color: colors.danger, fontSize: 13, fontFamily: font.medium, textAlign: "center", borderTopWidth: 1, borderTopColor: colors.line },
  sharing: { flex: 1, alignItems: "center", justifyContent: "center", gap: 18, padding: 32 },
  sharingText: { color: colors.text, fontSize: 18, fontFamily: font.medium, textAlign: "center" },
  sharingPercent: { color: colors.text, fontSize: 22, fontFamily: font.bold },
  bar: { width: "70%", height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: colors.line },
  barFill: { height: "100%", backgroundColor: GOLD },
  buttons: { flexDirection: "row", gap: 12 },
  button: { height: 40, paddingHorizontal: 22, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: GOLD },
  buttonText: { color: colors.page, fontSize: 14, fontFamily: font.bold },
  buttonQuiet: { backgroundColor: colors.line },
  buttonQuietText: { color: colors.text },
});
