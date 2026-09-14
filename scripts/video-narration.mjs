import { readFile, mkdir, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
const scenes = JSON.parse(await readFile("video/storyboard.json", "utf8"));
await mkdir("video/.work/audio", { recursive: true });
const tts = process.env.HALL_VIDEO_TTS || "/tmp/hall-video-tts-env/bin/edge-tts";
for (const scene of scenes) {
  const audio = `video/.work/audio/${scene.id}.mp3`;
  const result = spawnSync(tts, ["--voice", "en-US-AvaNeural", "--rate=-3%", "--pitch=+2Hz", "--text", scene.voice,
    "--write-media", audio, "--write-subtitles", `video/.work/audio/${scene.id}.srt`], { stdio: "inherit" });
  if (result.status !== 0) throw new Error(`Narration failed: ${scene.id}`);
  scene.audio = audio;
  scene.duration = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", audio], { encoding: "utf8" }).stdout.trim()) + 0.8;
  console.log(`Narration ready: ${scene.id} (${scene.duration.toFixed(1)}s)`);
}
await writeFile("video/.work/narration.json", JSON.stringify(scenes, null, 2));
