import { operate } from "./assets/operation.mjs";

const byId = (id) => document.getElementById(id);
const form = byId("calc-form");
function calculate() {
  const result = operate("Calculate", [byId("seedlings").value, byId("cells").value]);
  byId("result").value = result;
  byId("result").classList.toggle("invalid", result === "Invalid counts");
}
form.addEventListener("submit", (event) => { event.preventDefault(); calculate(); });
calculate();

const stations = [
  ["Captain", "Mission planning at Command Hall"],
  ["Pixel", "Frontend engineering at Design Studio"],
  ["Forge", "Backend engineering at Engineering Lab"],
  ["Link", "Integration engineering at Integration Hub"],
  ["Guardian", "Quality review at QA Lab"],
];
for (const [i, [name, description]] of stations.entries()) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "station";
  button.setAttribute("aria-pressed", String(i === 0));
  const portrait = document.createElement("span");
  portrait.className = "portrait";
  portrait.style.backgroundPositionX = -i * 20 + "px";
  button.append(portrait, name);
  button.addEventListener("click", () => {
    for (const other of byId("stations").children) other.setAttribute("aria-pressed", String(other === button));
    byId("station-detail").textContent = name + " · " + description;
  });
  byId("stations").append(button);
}

function table(headings, rows) {
  const grid = document.createElement("table");
  const header = grid.createTHead().insertRow();
  for (const name of headings) {
    const th = document.createElement("th");
    th.scope = "col"; th.textContent = name; header.append(th);
  }
  const body = grid.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const value of row) tr.insertCell().textContent = value;
  }
  return grid;
}

async function startReplay() {
  const response = await fetch("./assets/replay.json");
  if (!response.ok) throw Error("Recorded plan unavailable");
  const { steps, rounds, diff } = await response.json();
  const stage = byId("stage");
  const passCount = (lane) => lane.filter(Boolean).length;
  function render(scene, focus = false) {
    const milestone = [0, 0, 1, 2][scene];
    [...byId("steps").children].forEach((el, i) => {
      if (i === milestone) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
      el.classList.toggle("done", i < milestone);
    });
    if (scene === 0) {
      stage.innerHTML = '<h3>Review the sample plan</h3><p class="text-small">Captain proposed seven checks for rounding and invalid inputs. Approve the plan to walk through the recorded run.</p><details><summary>View the 7 acceptance checks</summary></details><div class="actions"><button class="primary" data-next>Approve sample plan</button><a class="small-link" href="#calculator">Try calculator</a></div>';
      stage.querySelector("details").append(table(["Seedlings", "Cells per tray", "Expected"], steps.map(s => [...s.values.map(x => x || "(blank)"), s.expected])));
    } else if (scene === 1) {
      stage.innerHTML = '<h3>Sample plan approved</h3><p class="text-small">Replay the local build to see what failed and how the backend agent repaired it.</p><div class="actions"><button class="primary" data-next>Replay build</button><button class="secondary" data-back>Back to plan</button></div>';
    } else if (scene === 2) {
      stage.innerHTML = '<h3>First attempt · fractional input failed</h3><p class="text-small">For 2.5 seedlings and 12 cells, the first version returned 1 tray. The plan required “Invalid counts”. The browser stopped at that failure.</p><p class="score warning"></p><div class="actions"><button class="primary" data-next>Review the repair</button></div>';
      stage.querySelector(".score").textContent = passCount(rounds[0].api) + "/7 API · " + passCount(rounds[0].browser) + "/7 browser passed";
    } else {
      stage.innerHTML = '<h3>Repair verified</h3><p class="text-small">Forge added a whole-number check before the existing calculation. The same seven cases passed through both the API and the browser.</p><p class="score"></p><details><summary>Inspect the repair diff</summary><pre tabindex="0"></pre><a class="small-link" href="./assets/tested.patch" download>Download full tested diff</a></details><div class="actions"><a class="primary" href="#calculator">Open calculator</a><button class="secondary" data-reset>Restart replay</button></div>';
      stage.querySelector(".score").textContent = passCount(rounds[1].api) + "/7 API · " + passCount(rounds[1].browser) + "/7 browser · " + rounds[1].sha.slice(0,8);
      stage.querySelector("pre").textContent = diff;
    }
    stage.querySelector("[data-next]")?.addEventListener("click", () => render(scene + 1, true));
    for (const btn of stage.querySelectorAll("[data-back],[data-reset]")) btn.addEventListener("click", () => render(0, true));
    if (focus) { const heading = stage.querySelector("h3"); heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }
  render(0);
}
startReplay().catch(() => { byId("stage").textContent = "The recorded plan could not load. Refresh to retry, or use the calculator below."; });
