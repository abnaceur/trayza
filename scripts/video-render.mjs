import { chromium } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
const work = "video/.work";
const scenes = JSON.parse(await readFile(`${work}/narration.json`, "utf8"));
const captures = JSON.parse(await readFile(`${work}/captures.json`, "utf8"));
const demo = JSON.parse(await readFile(`${work}/demo-context.json`, "utf8"));
await mkdir(`${work}/segments`, { recursive: true });
const escape = s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
for (const [index, scene] of scenes.entries()) {
  const capture = captures.find(c => c.id === scene.id);
  const mobile = capture?.mobile;
  const titleCard = !capture;
  scene.background = `${work}/${scene.id}-background.png`;
  let art = "";
  if (scene.id === "06-scan") art = `<div class="table-card"><span class="tiny">AL WAHDA MALL · ${escape(demo.tableName)}</span><h2>Your next bite<br>starts here.</h2><img src="${demo.qrImage}"><b>SCAN TO ORDER</b><p>Illustrated scan · real application QR</p></div>`;
  else if (titleCard) art = `<div class="journey"><div class="orb">${index === 0 ? "01" : "✓"}</div><h2>One connected<br><em>food hall.</em></h2><div class="steps"><span>ADMIN</span><span>CUSTOMER</span><span>RESTAURANT</span><span>DELIVERY</span></div><p>Configure. Scan. Order. Pay. Fulfill.</p></div>`;
  else art = `<div class="screen-frame ${mobile ? "phone" : "desktop"}">${mobile ? '<div class="speaker"></div>' : '<div class="browser-bar"><i></i><i></i><i></i><span>LIVE APPLICATION WALKTHROUGH</span></div>'}</div>`;
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;width:1920px;height:1080px;background:#f5f3eb;color:#18382d;font-family:Arial,sans-serif;overflow:hidden}
    body:after{content:"";position:absolute;right:-150px;top:-230px;width:820px;height:820px;border-radius:50%;background:#e4e9db;z-index:-1}
    header{position:absolute;left:70px;right:70px;top:48px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd4c8;padding-bottom:22px}
    .brand{font-size:25px;font-weight:800;letter-spacing:-1px}.brand span{color:#a74b2e}.edition{font-size:14px;letter-spacing:2px;color:#607065}
    .copy{position:absolute;top:190px;left:70px;width:${mobile || titleCard ? 860 : 460}px}.role{font-size:15px;letter-spacing:2px;font-weight:bold;color:#a14b30;margin-bottom:28px}
    h1{font-size:${mobile || titleCard ? 82 : 62}px;line-height:1.06;letter-spacing:-3px;margin:0 0 38px;white-space:pre-line;font-weight:700}
    ul{padding:0;list-style:none;max-width:${mobile || titleCard ? 730 : 420}px}li{font-size:${mobile || titleCard ? 25 : 21}px;line-height:1.45;margin:20px 0;padding-inline-start:25px;position:relative;color:#435c50}li:before{content:"";position:absolute;left:0;top:12px;background:#b9623e;width:8px;height:8px;border-radius:50%}
    .chapter{position:absolute;left:70px;bottom:180px;font-size:15px;letter-spacing:2px;color:#52695b}.progress{position:absolute;left:70px;right:70px;bottom:128px;height:4px;background:#dce2d6}.progress b{display:block;width:${(index+1)/scenes.length*100}%;height:100%;background:#ad5234}
    .disclaimer{position:absolute;right:70px;top:101px;font-size:13px;letter-spacing:1px;color:#6b6257}
    .screen-frame{position:absolute;background:white;box-shadow:0 20px 60px #18382d20}.desktop{left:570px;top:140px;width:1300px;height:820px;border:10px solid #dfe4d9;border-radius:18px}.browser-bar{position:absolute;top:-40px;left:0;display:flex;align-items:center;gap:7px;height:30px;font-size:10px;letter-spacing:1px;color:#536556}.browser-bar i{width:7px;height:7px;background:#9eae9d;border-radius:50%}.browser-bar span{margin-left:15px}
    .phone{left:1195px;top:135px;width:416px;height:790px;background:#18382d;border-radius:44px;border:12px solid #18382d}.speaker{position:absolute;left:140px;top:-7px;width:112px;height:15px;border-radius:20px;background:#18382d;z-index:5}
    .table-card{position:absolute;left:1120px;top:175px;width:590px;background:white;border:1px solid #d4daca;border-radius:28px;padding:44px;text-align:center;box-shadow:0 25px 70px #18382d1c}.tiny{font-size:13px;letter-spacing:1px;color:#6d7868}.table-card h2{font:italic 49px Georgia,serif;margin:26px 0 12px}.table-card img{width:285px;height:285px;display:block;margin:20px auto}.table-card b{letter-spacing:3px;font-size:18px}.table-card p{color:#677665;font-size:15px}
    .journey{position:absolute;left:1100px;top:215px;width:670px}.orb{width:112px;height:112px;background:#ab5335;color:white;border-radius:50%;display:grid;place-items:center;font-size:46px}.journey h2{font-size:74px;letter-spacing:-3px;line-height:1.06}.journey em{font-family:Georgia;font-weight:400}.steps{display:flex;gap:10px;flex-wrap:wrap}.steps span{padding:12px;border:1px solid #bfcbbb;border-radius:25px;font-size:12px;letter-spacing:1px}.journey p{font-size:23px;color:#52695b}
    </style></head><body><header><div class="brand">food hall<span>.</span></div><div class="edition">STAKEHOLDER WALKTHROUGH / AL WAHDA MALL</div></header><div class="disclaimer">DEVELOPMENT DEMO · SIMULATED PAYMENTS · SYNTHETIC NARRATION</div><div class="copy"><div class="role">${escape(scene.role)}</div><h1>${escape(scene.title)}</h1><ul>${scene.points.map(p=>`<li>${escape(p)}</li>`).join("")}</ul></div>${art}<div class="chapter">${String(index+1).padStart(2,"0")} / ${scenes.length} &nbsp; THE CONNECTED FOOD HALL</div><div class="progress"><b></b></div></body></html>`);
  await page.screenshot({ path: scene.background });
}
await browser.close();
function run(cmd,args){return new Promise((resolve,reject)=>{const p=spawn(cmd,args,{stdio:["ignore","ignore","pipe"]});let errors="";p.stderr.on("data",d=>errors=(errors+d).slice(-6000));p.on("error",reject);p.on("exit",code=>code?reject(new Error(errors)):resolve());});}
for (const scene of scenes) {
  const capture = captures.find(c => c.id === scene.id), output = `${work}/segments/${scene.id}.mp4`;
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-loop", "1", "-framerate", "30", "-i", scene.background];
  let filter, audioIndex;
  if (capture) {
    args.push("-ss", String(capture.start), "-t", String(capture.duration), "-i", capture.source, "-i", scene.audio);
    const w=capture.mobile?392:1280,h=capture.mobile?766:800,x=capture.mobile?1207:580,y=capture.mobile?147:150;
    const speed = Math.min(1, (scene.duration - 0.2) / capture.duration);
    filter = `[1:v]setpts=${speed}*(PTS-STARTPTS),scale=${w}:${h},setsar=1,tpad=stop_mode=clone:stop_duration=${scene.duration}[app];[0:v][app]overlay=${x}:${y}:eof_action=repeat[composed]`;
    audioIndex=2;
  } else { args.push("-i",scene.audio); filter="[0:v]null[composed]";audioIndex=1; }
  filter+=`;[composed]subtitles=${work}/audio/${scene.id}.srt:force_style='FontName=DejaVu Sans,FontSize=10,PrimaryColour=&H00FFFFFF,OutlineColour=&H00223818,BorderStyle=3,Outline=1,Shadow=0,MarginV=8,Alignment=2',fade=t=in:st=0:d=0.25,fade=t=out:st=${scene.duration-0.25}:d=0.25[v]`;
  args.push("-filter_complex_threads","2","-filter_complex",filter,"-map","[v]","-map",`${audioIndex}:a`,"-af","loudnorm=I=-16:TP=-1.5:LRA=11,apad","-t",String(scene.duration),"-r","30","-c:v","libx264","-preset","fast","-crf","20","-pix_fmt","yuv420p","-threads","4","-c:a","aac","-b:a","192k",output);
  await run("ffmpeg",args); console.log(`Rendered ${scene.id}`);
}
await writeFile(`${work}/concat.txt`,scenes.map(s=>`file 'segments/${s.id}.mp4'`).join("\n"));
let offset=0,index=1,srt="",chapters=";FFMETADATA1\ntitle=The Connected Food Hall — Stakeholder Walkthrough\ncomment=Development demonstration. Simulated payments. AI-generated American female narration.\n";
const parse=t=>{const [h,m,s]=t.replace(",",".").split(":").map(Number);return h*3600+m*60+s;};
const stamp=t=>{const ms=Math.round(t*1000);return `${String(Math.floor(ms/3600000)).padStart(2,"0")}:${String(Math.floor(ms/60000)%60).padStart(2,"0")}:${String(Math.floor(ms/1000)%60).padStart(2,"0")},${String(ms%1000).padStart(3,"0")}`;};
for(const scene of scenes){
  const content=await readFile(`${work}/audio/${scene.id}.srt`,"utf8");
  for(const block of content.trim().split(/\r?\n\r?\n/)){const lines=block.split(/\r?\n/);const times=lines[1]?.split(" --> ");if(times?.length===2)srt+=`${index++}\n${stamp(parse(times[0])+offset)} --> ${stamp(parse(times[1])+offset)}\n${lines.slice(2).join("\n")}\n\n`;}
  chapters+=`\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(offset*1000)}\nEND=${Math.round((offset+scene.duration)*1000)}\ntitle=${scene.title.replaceAll("\n"," ")}\n`; offset+=scene.duration;
}
await writeFile("video/stakeholder-walkthrough.en.srt",srt);
await writeFile(`${work}/chapters.ffmeta`,chapters);
await run("ffmpeg",["-y","-hide_banner","-loglevel","error","-f","concat","-safe","0","-i",`${work}/concat.txt`,"-i",`${work}/chapters.ffmeta`,"-map_metadata","1","-map_chapters","1","-c:v","copy","-c:a","aac","-ar","48000","-b:a","192k","-movflags","+faststart","video/stakeholder-walkthrough.mp4"]);
await run("ffmpeg",["-y","-hide_banner","-loglevel","error","-i","video/stakeholder-walkthrough.mp4","-vn","-c:a","libmp3lame","-q:a","2","video/stakeholder-narration.mp3"]);
await writeFile("video/narration-script.md", "# Stakeholder walkthrough narration\n\nVoice: en-US-AvaNeural. Synthetic American female voice; rate -3%, pitch +2 Hz.\n\n"+scenes.map(s=>`## ${s.title.replaceAll("\n"," ")}\n\n${s.voice}\n`).join("\n"));
console.log(`Final video ready: ${offset.toFixed(1)} seconds, 1920×1080, 30 fps.`);
