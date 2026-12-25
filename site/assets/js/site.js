// pictureplayoff.com: the download buttons for this visitor's computer, the latest release's version and sizes, the
// round on the hero's TV, the steps that play as you scroll, the ballot to try, the pictures up close, the sounds and
// the video. Every page works without it: the TV shows the winner, the steps stand still, pictures and the video
// open as plain files, and the download links go to the latest GitHub release and to the download page.

// The GitHub repository the game is published from (config.RELEASES_REPOSITORY in the game).
const REPO = "deonisius-dev/pictureplayoff";
const SITE = "https://www.pictureplayoff.com/";
// The installers' names end like this (installers/build.py), whatever version they carry.
const SUFFIX = { windows: "-Windows-Setup.exe", mac: "-macOS.pkg" };
const NAMES = { windows: "Windows", mac: "Mac" };
// Set to true once REPO names the real repository and its first release is out. Until then the site is a preview
// that's safe to send around: a bar says so, the download buttons explain instead of downloading, links into
// GitHub say they aren't ready yet, and nothing asks GitHub for the latest release.
const RELEASED = false;
// A copy served from this computer never downloads either.
const LOCAL = ["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname);
const PREVIEW = !RELEASED || LOCAL;
const REDUCED_MOTION = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Everything that plays by itself needs both: people who didn't ask for less motion, and a browser that can say what's
// on screen. Everyone else gets the same page, standing still.
const MOTION = !REDUCED_MOTION && "IntersectionObserver" in window;
const ICONS = document.querySelector("link[rel=stylesheet]").href.replace(/css\/site\.css.*$/, "img/icons.svg");

// ------------------------------------------------------------ the computer
function detectDevice() {
  const ua = navigator.userAgent || "";
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  if (/Android|iPhone|iPod/i.test(ua) || (navigator.userAgentData && navigator.userAgentData.mobile)) return "phone";
  // iPads say they're Macs; they're the Macs with a touch screen.
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "tablet";
  if (/CrOS/.test(ua)) return "linux";
  if (/Win/i.test(platform) || /Windows/.test(ua)) return "windows";
  if (/Mac/i.test(platform) || /Macintosh/.test(ua)) return "mac";
  if (/Linux|X11/i.test(platform + ua)) return "linux";
  return "unknown";
}
const DEVICE = detectDevice();
document.documentElement.dataset.device = DEVICE;

// ------------------------------------------------------------ small helpers
function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="${ICONS}#${name}"/></svg>`;
}
function setIcon(svg, name) {
  const use = svg && svg.querySelector("use");
  if (use) use.setAttribute("href", `${ICONS}#${name}`);
}
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function plainClick(event) {
  return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button);
}
// Calls back once, the first time each element is on screen.
function onceSeen(elements, seen, options) {
  const watcher = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      watcher.unobserve(entry.target);
      seen(entry.target);
    });
  }, options);
  elements.forEach((element) => watcher.observe(element));
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function megabytes(bytes) {
  return `${Math.round(bytes / 1e6)} MB`;
}
function toast(text) {
  document.querySelectorAll(".toast").forEach((old) => old.remove());
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 3600);
}
function store(key, value) {
  try {
    if (value === undefined) return JSON.parse(sessionStorage.getItem(key) || "null");
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    return null;
  }
  return value;
}

// ---------------------------------------------------------- latest release
// One request to GitHub's public API for the version, the date and each installer's real link and size. When it
// fails (offline, rate limited, no release yet), the pages keep their plain links.
async function latestRelease() {
  const cached = store("pp-release");
  if (cached) return cached;
  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) return null;
    const data = await response.json();
    const release = {
      version: String(data.tag_name || "").replace(/^v/i, ""),
      date: data.published_at || "",
      page: String(data.html_url || "").startsWith("https://github.com/") ? data.html_url : "",
      files: {},
    };
    for (const [os, suffix] of Object.entries(SUFFIX)) {
      const asset = (data.assets || []).find((a) => String(a.name || "").endsWith(suffix));
      const url = asset && String(asset.browser_download_url || "");
      if (url.startsWith("https://github.com/")) release.files[os] = { url, size: asset.size, name: asset.name };
    }
    return store("pp-release", release);
  } catch {
    return null;
  }
}

function fileUrl(os, release) {
  const file = release && release.files[os];
  if (file) return file.url;
  const name = os === "mac" ? "PicturePlayoff-macOS.pkg" : "PicturePlayoff-Windows-Setup.exe";
  return `https://github.com/${REPO}/releases/latest/download/${name}`;
}

function showRelease(release) {
  if (!release || !release.version) return;
  const date = release.date ? new Date(release.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
  document.querySelectorAll("[data-release-line]").forEach((el) => {
    el.textContent = `Version ${release.version}${date ? `, released ${date}` : ""}. Free for Windows and Mac.`;
  });
  for (const os of Object.keys(SUFFIX)) {
    const file = release.files[os];
    if (!file) continue;
    document.querySelectorAll(`[data-file="${os}"]`).forEach((a) => { a.href = file.url; });
    document.querySelectorAll(`[data-meta="${os}"]`).forEach((el) => {
      el.textContent = `${el.dataset.kind || (os === "mac" ? "Installer (.pkg)" : "Installer (.exe)")} · ${megabytes(file.size)} · version ${release.version}`;
    });
  }
  updateCtaMeta(release);
}

// ------------------------------------------------------- the main buttons
function updateCtaMeta(release) {
  const meta = document.querySelector("[data-cta-meta]");
  if (!meta) return;
  if (DEVICE === "windows" || DEVICE === "mac") {
    const other = DEVICE === "mac" ? "Windows" : "Mac";
    const file = release && release.files[DEVICE];
    const facts = [release && release.version ? `Version ${release.version}` : "", file ? megabytes(file.size) : ""].filter(Boolean).join(" · ");
    meta.innerHTML = `${facts ? `${facts}. ` : ""}Also for <a href="#download">${other}</a>.`;
  } else if (DEVICE === "phone" || DEVICE === "tablet") {
    meta.innerHTML = "It installs on a <b>Windows PC or Mac</b>; phones and tablets join from the browser.";
  } else if (DEVICE === "linux") {
    meta.innerHTML = "On Linux, run it from the code. Also for <a href=\"#download\">Windows and Mac</a>.";
  }
}

async function sendToComputer() {
  const url = new URL("download/", SITE).href;
  if (navigator.share) {
    try {
      await navigator.share({ title: "PicturePlayoff", text: "Download PicturePlayoff on your computer:", url });
      return;
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied. Open it on your Windows PC or Mac.");
  } catch {
    toast("Open pictureplayoff.com on your Windows PC or Mac.");
  }
}

function setupCta(release) {
  document.querySelectorAll("[data-cta]").forEach((a) => {
    const label = a.querySelector("[data-cta-label]");
    if (DEVICE === "windows" || DEVICE === "mac") {
      a.href = fileUrl(DEVICE, release);
      a.dataset.file = DEVICE;
      label.textContent = `Download for ${NAMES[DEVICE]}`;
    } else if (DEVICE === "phone" || DEVICE === "tablet") {
      label.textContent = "Send it to your computer";
      setIcon(a.querySelector("[data-cta-icon]"), "share");
      a.addEventListener("click", (event) => {
        event.preventDefault();
        sendToComputer();
      });
    } else if (DEVICE === "linux") {
      a.href = `${a.getAttribute("href").split("#")[0]}#linux`;
      label.textContent = "Get it for Linux";
      setIcon(a.querySelector("[data-cta-icon]"), "terminal");
    }
  });
  updateCtaMeta(release);
  document.querySelectorAll(`[data-platform="${DEVICE}"]`).forEach((el) => el.classList.add("is-yours"));
}

// ------------------------------------------------------- the download sheet
function setupSheet() {
  const sheet = document.querySelector("[data-sheet]");
  if (!sheet || typeof sheet.showModal !== "function") return;
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-file]");
    if (!link || !plainClick(event)) return;
    const os = link.dataset.file;
    if (PREVIEW) event.preventDefault(); // nothing to download yet; show what would happen
    // Let the browser start the download first, then explain the next clicks.
    setTimeout(() => openSheet(sheet, os, link.href), 60);
  });
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet || event.target.closest("[data-sheet-guide]")) sheet.close(); // the backdrop, or the steps
  });
}

// Before the first release: say it's a preview, and keep links into the not-yet-public repository from leading
// nowhere (or to someone else's page).
function setupPreview() {
  document.querySelectorAll("[data-preview-bar]").forEach((bar) => { bar.hidden = RELEASED; });
  if (RELEASED) return;
  document.addEventListener("click", (event) => {
    const link = event.target.closest(`a[href^="https://github.com/${REPO}"]`);
    if (!link || link.dataset.file) return; // the download buttons have their own explanation
    event.preventDefault();
    toast("The links to GitHub work once PicturePlayoff is published.");
  });
}

// On a phone or tablet: say where it installs, and offer to send the link on.
function setupDevicePage() {
  if (DEVICE === "phone" || DEVICE === "tablet") document.querySelectorAll("[data-on-device]").forEach((el) => { el.hidden = false; });
  document.querySelectorAll("[data-send]").forEach((button) => button.addEventListener("click", sendToComputer));
}

function openSheet(sheet, os, href) {
  const release = store("pp-release");
  const file = release && release.files[os];
  sheet.querySelector("[data-sheet-file]").textContent = file
    ? `${file.name} · ${megabytes(file.size)}`
    : `PicturePlayoff for ${NAMES[os]}`;
  sheet.querySelectorAll("[data-sheet-steps]").forEach((list) => { list.hidden = list.dataset.sheetSteps !== os; });
  const guide = sheet.querySelector("[data-sheet-guide]");
  guide.href = guide.getAttribute("href").split("#")[0] + `#${os}`;
  sheet.querySelector("[data-sheet-retry]").href = href;
  sheet.querySelector("[data-preview-note]").hidden = !PREVIEW;
  if (!sheet.open) sheet.showModal();
}

// ------------------------------------------------------------- the ballot
// The sample round that comes with the game (pictureplayoff/static/tour/en.json): three AI players' pictures and a
// newcomer's, here called Maya. The AI players' votes and words are theirs from that round.
const BALLOT = {
  pics: {
    dali: { name: "Salvador Dali", thing: "anglerfish", face: "face-dali.webp", color: "#FF8A3D" },
    maya: { name: "Maya", thing: "giraffe", initial: "M", color: "#2FE0B8" },
    dracula: { name: "Dracula", thing: "wolf", face: "face-dracula.webp", color: "#FF5A5F" },
    susan: { name: "Susan", thing: "raccoon", face: "face-susan.webp", color: "#B57BFF" },
  },
  votes: [
    { from: "dracula", for: "dali", says: "An abyssal beast with immaculate dinner manners and lovely spilled crimson? Truly, an unexpected dinner guest after my own heart." },
    { from: "susan", for: "maya", says: "Omg that giraffe stealing cake is pure viral perfection! 🦒✨ Literally booking my flights right now, besties!" },
    { from: "dali", for: "maya", says: "An architectural neck invading bourgeois decorum to devour sugar! Pure, magnificent delirium—Dalí approves of this monstrously divine interruption!" },
    { from: "maya", for: "susan" },
  ],
};
const YOU = { name: "You", color: "#F3F6FF" };

function chip(id) {
  const p = BALLOT.pics[id];
  const img = ICONS.replace(/icons\.svg$/, p.face || "");
  const inside = p.face ? `<img src="${img}" width="30" height="30" alt="">` : escapeHtml(p.initial);
  return `<span class="chip" style="--c:${p.color}">${inside}</span>`;
}
function whose(id) {
  const p = BALLOT.pics[id];
  return `${p.name}'s ${p.thing}`;
}
function votesText(count) {
  return count === 0 ? "No votes" : count === 1 ? "1 vote" : `${count} votes`;
}
function joinNames(names) {
  return names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function setupBallot() {
  const ballot = document.querySelector("[data-ballot]");
  if (!ballot) return;
  const result = ballot.querySelector("[data-result]");
  const hint = ballot.querySelector("[data-ballot-hint]");
  const hintText = hint.querySelector("span");
  const promise = hintText.textContent;

  ballot.addEventListener("click", (event) => {
    const button = event.target.closest("[data-vote]");
    if (button) count(button.dataset.vote);
    if (event.target.closest("[data-again]")) reset();
  });

  // A moment of suspense, as on the big screen, then who made which.
  async function count(pick) {
    if (ballot.classList.contains("is-counting")) return;
    ballot.classList.add("is-counting");
    ballot.querySelector(`[data-pic="${pick}"]`).classList.add("is-mine");
    hint.classList.add("is-counting");
    hintText.textContent = "Counting the votes";
    await wait(REDUCED_MOTION ? 0 : 1100);
    ballot.classList.remove("is-counting");
    hint.classList.remove("is-counting");
    hintText.textContent = promise;
    reveal(pick);
  }

  function reveal(pick) {
    const votes = [...BALLOT.votes, { from: "you", for: pick }];
    const tally = Object.fromEntries(Object.keys(BALLOT.pics).map((id) => [id, []]));
    votes.forEach((v) => tally[v.for].push(v.from));
    const most = Math.max(...Object.values(tally).map((list) => list.length));
    const winners = Object.keys(tally).filter((id) => tally[id].length === most);

    ballot.querySelectorAll("[data-pic]").forEach((card) => {
      const id = card.dataset.pic;
      const p = BALLOT.pics[id];
      card.classList.toggle("is-winner", winners.includes(id));
      card.classList.toggle("is-mine", id === pick);
      const dots = tally[id].map((from, i) => `<i style="--c:${(BALLOT.pics[from] || YOU).color};--i:${i}" title="${escapeHtml((BALLOT.pics[from] || YOU).name)}"></i>`).join("");
      card.querySelector("[data-who]").innerHTML =
        `<span class="vote-card__maker">${chip(id)}<span><b>${escapeHtml(p.name)}</b>` +
        `${p.face ? '<span class="tag tag--ai">AI player</span>' : '<span class="tag tag--friend">Friend</span>'}</span></span>` +
        `<span class="vote-card__votes">${votesText(tally[id].length)}<span class="dots">${dots}</span></span>`;
    });

    const title = winners.length === 1
      ? `${whose(winners[0])} wins the round`
      : `A tie: ${joinNames(winners.map(whose))} share the round`;
    const comments = BALLOT.votes.filter((v) => v.says).map((v) => `
      <li class="comment" style="--c:${BALLOT.pics[v.from].color}">
        ${chip(v.from)}
        <div><span class="comment__who"><b>${escapeHtml(BALLOT.pics[v.from].name)}</b> voted for ${escapeHtml(whose(v.for))}</span>
        <p>${escapeHtml(v.says)}</p></div>
      </li>`).join("");
    result.innerHTML = `
      <p class="result__title">${icon("crown")}${escapeHtml(title)}</p>
      <p class="result__mine">Your vote went to ${escapeHtml(whose(pick))}. Here's how the AI players voted, in their own words:</p>
      <ul class="comments">${comments}</ul>
      <div class="result__foot">
        <p>In a game, they say this in the chat, and out loud when voices are on.</p>
        <button class="btn" type="button" data-again>${icon("refresh")}Vote again</button>
      </div>`;
    ballot.classList.add("is-revealed");
    hint.hidden = true;
    result.hidden = false;
    confetti(ballot);
    // On a phone the cards and the winner's name fill the window; on a wide screen the comments fit too.
    const wide = matchMedia("(min-width: 900px)").matches;
    (wide ? result : ballot).scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: wide ? "nearest" : "start" });
  }

  function reset() {
    ballot.classList.remove("is-revealed");
    ballot.querySelectorAll("[data-pic]").forEach((card) => card.classList.remove("is-winner", "is-mine"));
    result.hidden = true;
    result.innerHTML = "";
    hint.hidden = false;
    const first = ballot.querySelector("[data-vote]");
    first.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "center" });
    first.focus({ preventScroll: true });
  }
}

function confetti(container, pieces = 46, fall = 420) {
  if (REDUCED_MOTION) return;
  const colors = ["#FFB81C", "#FF5A5F", "#4FC3FF", "#2FE0B8", "#B57BFF", "#FF8A3D", "#F3F6FF"];
  const layer = document.createElement("span");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < pieces; i++) {
    const bit = document.createElement("i");
    bit.style.left = `${Math.random() * 100}%`;
    bit.style.background = colors[i % colors.length];
    bit.style.setProperty("--dx", `${(Math.random() - 0.5) * 160}px`);
    bit.style.setProperty("--dy", `${fall * (0.6 + Math.random() * 0.7)}px`);
    bit.style.setProperty("--r", `${(Math.random() - 0.5) * 900}deg`);
    bit.style.animationDelay = `${Math.random() * 0.5}s`;
    layer.append(bit);
  }
  container.append(layer);
  setTimeout(() => layer.remove(), 2800);
}

// -------------------------------------------------- words become a picture
// A blank canvas in the maker's color over a picture, and a brush that paints it away in a few strokes: three lines side
// by side in a mask, drawn from their start to their end. The class is-blank shows the canvas, is-painting paints.
const STROKES = [[0, 15], [-8.6, 6.5], [8.6, 6.5]].map(([shift, width]) => {
  let path = "";
  for (let row = 0; row < 6; row++) {
    const [from, to] = row % 2 ? [176, -16] : [-16, 176];
    const y = row * 17.4 + 2 + shift;
    path += `${row ? "L" : "M"}${from} ${y.toFixed(1)}Q80 ${(y - 7).toFixed(1)} ${to} ${(y + 5).toFixed(1)}`;
  }
  return `<path pathLength="1" stroke-width="${width}" d="${path}"/>`;
}).join("");
let canvases = 0;
function addCanvas(element) {
  const id = `canvas-${++canvases}`;
  element.insertAdjacentHTML("beforeend", `<svg class="cover" viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true">
    <mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="90"><path fill="#fff" d="M0 0h160v90H0z"/><g class="cover__brush">${STROKES}</g></mask>
    <path class="cover__paint" mask="url(#${id})" d="M0 0h160v90H0z"/></svg>`);
}
const PAINTING = 1450; // ms, a little more than the slowest stroke in site.css
async function paint(element) {
  const image = element.querySelector("img");
  image.loading = "eager";
  await Promise.race([image.decode().catch(() => {}), wait(4000)]); // the picture itself, or a slow connection's limit
  element.classList.add("is-painting");
  element.classList.remove("is-blank");
  await wait(PAINTING);
  element.classList.remove("is-painting");
}

// ---------------------------------------------------------- the hero's TV
// It shows the winner first (that's what the HTML has), then plays the round twice: each friend's words, the picture
// painted from them, and the winner again. The button pauses it, and it rests while it's off screen.
function setupRoom() {
  const room = document.querySelector("[data-room]");
  if (!room || !MOTION) return;
  const tv = room.querySelector(".tv");
  const shots = [...room.querySelectorAll("[data-shot]")];
  const button = room.querySelector("[data-room-toggle]");
  let round = 0;
  let step = -1; // the winner; then three steps for each picture
  let playing = true;
  let onScreen = true;
  let timer = 0;
  shots.forEach(addCanvas);

  const show = (index) => shots.forEach((shot, i) => {
    shot.classList.toggle("is-on", i === index);
    if (i !== index) shot.classList.remove("is-blank", "is-painting");
  });
  const STEPS = shots.flatMap((shot, i) => [
    () => {
      tv.classList.remove("is-win");
      tv.classList.add("is-blank");
      shot.classList.add("is-blank");
      show(i);
      return 1500;
    },
    async () => {
      const painted = paint(shot);
      setTimeout(() => tv.classList.remove("is-blank"), 500);
      await painted;
      return i === shots.length - 1 ? 900 : 2000;
    },
  ]);
  STEPS.push(() => {
    tv.classList.add("is-win");
    room.classList.add("is-cheering");
    setTimeout(() => room.classList.remove("is-cheering"), 1500);
    confetti(room, 54, room.clientHeight);
    round += 1;
    return 6000;
  });

  async function next() {
    timer = 0;
    if (!playing || !onScreen || document.hidden) return;
    step = (step + 1) % STEPS.length;
    const pause = await STEPS[step]();
    if (step === STEPS.length - 1 && round >= 2) {
      setPlaying(false);
      round = 0;
      return;
    }
    schedule(pause);
  }
  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(next, ms);
  }
  function setPlaying(value) {
    playing = value;
    setIcon(button.querySelector("svg"), playing ? "pause" : "play");
    button.querySelector(".sr-only").textContent = playing ? "Pause the pictures on the TV" : "Play the round on the TV";
  }

  button.hidden = false;
  button.addEventListener("click", () => {
    setPlaying(!playing);
    if (playing) schedule(200);
    else clearTimeout(timer);
  });
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen && playing && !timer) schedule(600);
  }, { threshold: 0.3 }).observe(room);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && playing && onScreen && !timer) schedule(600); });
  schedule(3200);
}

// ------------------------------------------------------- how a round goes
// Each scene plays once, when it's first on screen. On a wide screen they take turns in one sticky place: the step in
// the middle of the window brings up its scene.
function setupStory() {
  const list = document.querySelector("[data-story]");
  if (!list || !MOTION) return;
  const scenes = [...list.querySelectorAll("[data-scene]")];
  const texts = [...list.querySelectorAll("[data-beat]")];
  const wide = matchMedia("(min-width: 980px) and (min-height: 600px)");
  document.documentElement.classList.add("has-motion");

  const canvases = [...list.querySelectorAll(".paint__pics li")].map((item) => {
    const picture = item.querySelector(".paint");
    const words = document.createElement("span");
    words.className = "paint__words";
    words.setAttribute("aria-hidden", "true");
    words.textContent = item.querySelector("p").lastChild.textContent;
    picture.append(words);
    addCanvas(picture);
    picture.classList.add("is-blank");
    return picture;
  });
  const box = list.querySelector("[data-type]");
  const description = box.textContent;
  const type = (count) => {
    box.innerHTML = `${escapeHtml(description.slice(0, count))}<span class="write__caret"></span><span class="is-ahead">${escapeHtml(description.slice(count))}</span>`;
  };
  type(0);

  const scripts = {
    async "scene--write"() {
      await wait(900);
      for (let count = 0; count <= description.length; count += 2) {
        type(count);
        await wait(46);
      }
      box.textContent = description;
    },
    async "scene--paint"() {
      await wait(500);
      canvases.forEach((picture, i) => setTimeout(() => paint(picture), 400 + i * 800));
    },
    async "scene--win"(scene) {
      await wait(1100);
      confetti(scene, 60, scene.clientHeight);
    },
  };
  function play(scene) {
    if (scene.classList.contains("is-on")) return;
    scene.classList.add("is-on");
    const name = Object.keys(scripts).find((key) => scene.classList.contains(key));
    if (name) scripts[name](scene);
  }

  let current = 0;
  const mark = () => {
    scenes.forEach((scene, i) => scene.classList.toggle("is-current", i === current));
    texts.forEach((text, i) => text.classList.toggle("is-current", i === current));
  };
  const arrange = () => {
    list.classList.toggle("is-live", wide.matches);
    mark();
  };
  wide.addEventListener("change", arrange);
  arrange();

  const visible = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting && (!wide.matches || entry.target === scenes[current])) play(entry.target);
  }), { threshold: 0.55 });
  scenes.forEach((scene) => visible.observe(scene));
  const middle = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting || !wide.matches) return;
    current = texts.indexOf(entry.target);
    mark();
    play(scenes[current]);
  }), { rootMargin: "-46% 0px -46% 0px" });
  texts.forEach((text) => middle.observe(text));
}

// ------------------------------------------------- things that come in once
// Only what's still below the window when the page opens; a group (the ballot, the cards to swipe) comes in together.
function setupReveals() {
  if (!MOTION) return;
  const below = [...document.querySelectorAll("[data-reveal]")].filter((el) => el.getBoundingClientRect().top > innerHeight * 0.9);
  const groups = new Map();
  below.forEach((el) => {
    const trigger = el.closest("[data-reveal-group]") || el;
    groups.set(trigger, [...(groups.get(trigger) || []), el]);
  });
  onceSeen([...groups.keys()], (trigger) => groups.get(trigger).forEach((el) => {
    el.classList.add("is-revealing");
    requestAnimationFrame(() => el.classList.remove("will-reveal"));
    setTimeout(() => el.classList.remove("is-revealing"), 1800);
  }), { threshold: 0.12, rootMargin: "0px 0px -7% 0px" });
  below.forEach((el) => el.classList.add("will-reveal")); // hidden last, once they're sure to come back
}

// The section you're in, marked in the top bar.
function setupSpy() {
  const nav = document.querySelector("[data-spy]");
  if (!nav || !("IntersectionObserver" in window)) return;
  const links = new Map([...nav.querySelectorAll("a")].map((a) => [document.querySelector(a.hash), a]).filter(([section]) => section));
  const watcher = new IntersectionObserver((entries) => entries.forEach((entry) => {
    const link = links.get(entry.target);
    if (entry.isIntersecting) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }), { rootMargin: "-45% 0px -54% 0px" });
  links.forEach((_, section) => watcher.observe(section));
}

// ------------------------------------------------------ pictures up close
// Every link with data-view opens its picture in the dialog, with who made it, their words and the group's others.
function setupViewer() {
  const box = document.querySelector("[data-viewer]");
  if (!box || typeof box.showModal !== "function") return;
  const image = box.querySelector("[data-viewer-img]");
  let group = [];
  let at = 0;
  const show = (index) => {
    at = (index + group.length) % group.length;
    const link = group[at];
    const thumb = link.querySelector("img");
    image.src = link.href;
    image.alt = thumb.alt;
    image.width = thumb.width * 2;
    image.height = thumb.height * 2;
    box.querySelector("[data-viewer-by]").textContent = link.dataset.by;
    box.querySelector("[data-viewer-words]").textContent = link.dataset.words;
    box.querySelector("[data-viewer-count]").textContent = `${at + 1} of ${group.length}`;
    const chip = box.querySelector("[data-viewer-chip]");
    chip.style.setProperty("--c", getComputedStyle(link).getPropertyValue("--c") || "var(--rail)");
    chip.innerHTML = link.dataset.face ? `<img src="${escapeHtml(link.dataset.face)}" width="48" height="48" alt="">` : escapeHtml(link.dataset.by[0]);
    [1, -1].forEach((side) => { new Image().src = group[(at + side + group.length) % group.length].href; });
  };
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-view], a[data-view-open]");
    if (!link || !plainClick(event)) return;
    event.preventDefault();
    group = [...document.querySelectorAll(`a[data-view="${link.dataset.view || link.dataset.viewOpen}"]`)];
    show(Math.max(0, group.indexOf(link)));
    box.showModal();
  });
  box.addEventListener("click", (event) => {
    if (event.target === box) box.close();
    const button = event.target.closest("[data-viewer-step]");
    if (button) show(at + Number(button.dataset.viewerStep));
  });
  box.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") show(at + 1);
    if (event.key === "ArrowLeft") show(at - 1);
  });
}

// ------------------------------------------------------ sounds and videos
// The dragon picture's music and the AI players' voices. One plays at a time.
function setupSounds() {
  let stopCurrent = () => {};
  document.querySelectorAll("[data-sound]").forEach((button) => {
    let audio = null;
    const label = button.querySelector("[data-sound-label]");
    const time = button.querySelector("[data-sound-time]");
    const ring = button.querySelector(".play-music__ring");
    const card = button.closest("[data-music-card]"); // its picture moves while the music plays
    const length = time && time.textContent;
    const stop = () => {
      if (audio) audio.pause();
      button.setAttribute("aria-pressed", "false");
      label.textContent = button.dataset.playLabel;
      if (ring) setIcon(ring.querySelector("svg"), "play");
      if (card) card.classList.add("is-held");
    };
    const reset = () => {
      stop();
      if (time) time.textContent = length;
      if (ring) ring.style.setProperty("--p", "0%");
      if (card) card.classList.remove("is-playing", "is-held");
    };
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      if (!audio) {
        audio = new Audio(button.dataset.sound);
        audio.addEventListener("ended", reset);
        audio.addEventListener("timeupdate", () => {
          if (!audio.duration || !time) return;
          ring.style.setProperty("--p", `${(audio.currentTime / audio.duration) * 100}%`);
          time.textContent = `0:${String(Math.max(0, Math.ceil(audio.duration - audio.currentTime))).padStart(2, "0")}`;
        });
      }
      if (!audio.paused) {
        stop();
        return;
      }
      stopCurrent();
      stopCurrent = stop;
      audio.play().then(() => {
        button.setAttribute("aria-pressed", "true");
        label.textContent = ring ? "Pause" : "Stop";
        if (ring) setIcon(ring.querySelector("svg"), "pause");
        if (card) {
          card.classList.add("is-playing");
          card.classList.remove("is-held");
        }
      }).catch(() => toast("This browser couldn't play the sound."));
    });
  });
}

function setupVideos() {
  // The game's video opens over the page and plays at once. It loads only then, and so does its still.
  const theater = document.querySelector("[data-theater-box]");
  if (theater && typeof theater.showModal === "function") {
    const video = theater.querySelector("video");
    document.querySelectorAll("a[data-theater]").forEach((link) => link.addEventListener("click", (event) => {
      if (!plainClick(event)) return;
      event.preventDefault();
      document.querySelectorAll('[data-sound][aria-pressed="true"]').forEach((button) => button.click()); // one sound at a time
      if (!video.poster) video.poster = video.dataset.poster;
      theater.showModal();
      video.focus(); // so the space bar pauses it, as people expect
      video.play().catch(() => {}); // the player's own button is there
    }));
    theater.addEventListener("close", () => video.pause());
    theater.querySelector("a").addEventListener("click", () => video.pause()); // they go on watching on YouTube
    theater.addEventListener("click", (event) => { if (event.target === theater) theater.close(); });
    // Safari alone doesn't pause a video with the space bar: it scrolls the page behind the box. (Only Safari has this
    // function. The other browsers do it themselves, and in full screen so does Safari.)
    if (video.webkitSetPresentationMode) document.addEventListener("keydown", (event) => {
      if (event.key !== " " || !theater.open || document.fullscreenElement || event.target.closest("a, button")) return;
      event.preventDefault();
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    });
  }

  // Short looping movies play while they're on screen, never for people who asked for less motion.
  const loops = document.querySelectorAll("video[data-autoplay]");
  if (!MOTION) {
    loops.forEach((video) => { video.controls = true; });
    return;
  }
  const watcher = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) entry.target.play().catch(() => { entry.target.controls = true; });
      else entry.target.pause();
    });
  }, { threshold: 0.4 });
  loops.forEach((video) => watcher.observe(video));
}

// ------------------------------------------------- the download page's tabs
function setupTabs() {
  const tabs = document.querySelector("[data-os-tabs]");
  if (!tabs) return;
  const buttons = [...tabs.querySelectorAll("[data-os]")];
  const panels = [...document.querySelectorAll("[data-os-panel]")];
  const choose = (os, push) => {
    buttons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.os === os)));
    panels.forEach((p) => { p.hidden = p.dataset.osPanel !== os; });
    if (push) {
      try {
        history.replaceState(null, "", `#${os}`);
      } catch {
        // some sandboxed frames refuse; the tab still changes
      }
    }
  };
  tabs.hidden = false;
  buttons.forEach((b) => b.addEventListener("click", () => choose(b.dataset.os, true)));
  tabs.addEventListener("keydown", (event) => {
    const i = buttons.indexOf(document.activeElement);
    if (i < 0 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const next = buttons[(i + (event.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
    next.focus();
    choose(next.dataset.os, true);
  });
  const fromHash = location.hash.slice(1);
  const known = buttons.map((b) => b.dataset.os);
  choose(known.includes(fromHash) ? fromHash : known.includes(DEVICE) ? DEVICE : "windows", false);
  window.addEventListener("hashchange", () => {
    const os = location.hash.slice(1);
    if (known.includes(os)) choose(os, false);
  });
}

// ------------------------------------------------------------------- start
const cachedRelease = store("pp-release");
// The downloads first, then the rest; one that fails doesn't take the others with it.
[
  () => setupCta(cachedRelease),
  () => showRelease(cachedRelease),
  setupPreview,
  setupSheet,
  setupDevicePage,
  setupTabs,
  setupBallot,
  setupViewer,
  setupSounds,
  setupVideos,
  setupSpy,
  setupReveals,
  setupRoom,
  setupStory,
].forEach((setup) => {
  try {
    setup();
  } catch (error) {
    console.error(error);
  }
});
if (!PREVIEW && !cachedRelease) latestRelease().then(showRelease);
