const $ = (s) => document.querySelector(s);
const examples = [
  [
    "Romans 8, 24–25",
    "romans/8",
    $("#answer").textContent,
    "Paul describes hope as waiting for what we cannot yet see. Name what you fear losing. Then ask which act of care is still possible while you wait.",
    "Sit for a moment with the question you most want answered. What do you love that makes waiting so hard? Bring that love to God in a sentence, and leave a little silence after it.",
  ],
  [
    "Matthew 6, 7–8",
    "matthew/6",
    "When your mind wanders, begin again with a simple word of love.",
    "Jesus reminds us that the Father already knows what we need. If a worry keeps interrupting your prayer, try making that worry the first thing you pray about.",
    "What keeps returning to your attention? Perhaps it is someone you love. Say their name before God. Let the next moment be quiet. Each time you notice yourself wandering, you have another chance to return.",
  ],
  [
    "Luke 10, 25–37",
    "luke/10",
    "In the parable of the Samaritan, the neighbor is the one who stops to show mercy.",
    "Jesus turns a question about who qualifies into a question about who acts. The Samaritan sees a wounded stranger, stops and pays for his care. Whose need could change your plans today?",
    "Imagine walking along that road. What would make you hurry past? Stay with that hesitation for a moment. Then picture the small first movement of mercy, the step toward a stranger who needs you.",
  ],
];
let mode = 0;
const buttons = [...document.querySelectorAll(".modes button")];
function answer() {
  const [title, path, ...replies] = examples[$("#question").selectedIndex];
  $("#answer").textContent = replies[mode];
  $("#ref").href = "https://bible.usccb.org/bible/" + path;
  $("#ref").textContent = title + " →";
  buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === mode));
  if (active && $("#answer").animate)
    $("#answer").animate(
      [{ clipPath: "inset(0 0 98%)" }, { clipPath: "inset(0)" }],
      { duration: 750, easing: "steps(12)" },
    );
}
buttons.forEach((b, i) => {
  b.disabled = false;
  b.onclick = () => {
    mode = i;
    answer();
  };
});
$("#question").disabled = false;
$("#question").onchange = answer;
const articles = [...document.querySelectorAll("article")];
const stage = document.createElement("div");
stage.className = "stage";
$(".tour").prepend(stage);
articles.forEach((a) => stage.append(a.querySelector("img").cloneNode()));
const reduce = matchMedia("(prefers-reduced-motion:reduce)");
const motion = $("#motion");
let active = false,
  paused = false,
  frame = 0;
const clamp = (n) => Math.min(1, Math.max(0, n));
function update() {
  frame = 0;
  if (!active) return;
  const h = innerHeight;
  const rect = (s) => $(s).getBoundingClientRect();
  const progress = (s) => {
    const r = rect(s);
    return clamp((h - r.top) / (h + r.height));
  };
  $(".progress").style.transform =
    "scaleX(" +
    clamp(scrollY / (document.documentElement.scrollHeight - h)) +
    ")";
  const hero = rect(".hero");
  $(".scene").style.setProperty(
    "--shift",
    Math.min(innerWidth < 701 ? 24 : 78, scrollY * 0.11) + "px",
  );
  $(".dust").style.display = hero.bottom < 0 ? "none" : "";
  $("#confessions").style.setProperty(
    "--lit",
    clamp(progress("#confessions") * 2.2 - 0.1),
  );
  $(".bio").style.setProperty("--drift", (progress(".bio") - 0.5) * 55 + "px");
  let selected = 0;
  articles.forEach((a, i) => {
    if (a.getBoundingClientRect().top < h * 0.5) selected = i;
  });
  articles.forEach((a, i) => {
    a.classList.toggle("selected", selected === i);
    const img = stage.children[i];
    if (
      img.classList.toggle("selected", selected === i) &&
      img.dataset.shown !== "yes" &&
      i === 0 &&
      rect(".tour").top < h * 0.68 &&
      img.offsetWidth &&
      img.animate
    ) {
      img.dataset.shown = "yes";
      img.animate([{ clipPath: "inset(0 0 65%)" }, { clipPath: "inset(0)" }], {
        duration: 1150,
        easing: "steps(16)",
      });
    }
  });
  const orbit = $("#orbit"),
    t = clamp(progress(".day") * 1.6 - 0.3);
  const pt = orbit.getPointAtLength(t * orbit.getTotalLength());
  $(".day circle").setAttribute("cx", pt.x);
  $(".day circle").setAttribute("cy", pt.y);
  $(".day").style.setProperty("--night", clamp(t * 2 - 0.9));
  $(".day").style.setProperty("--sun", t * 100 + "%");
  $(".day").style.setProperty("--warmth", Math.sin(t * Math.PI) * 0.6 + 0.1);
  $(".day").style.setProperty("--path", 1 - t);
  $(".stage").style.setProperty(
    "--reveal",
    clamp(((h - rect(".tour").top) / h) * 1.6),
  );
}
function request() {
  if (active && !frame) frame = requestAnimationFrame(update);
}
function apply() {
  active = !reduce.matches && !paused;
  document.body.classList.toggle("active", active);
  motion.hidden = reduce.matches;
  motion.classList.toggle("paused", !active);
  motion.setAttribute("aria-label", active ? "Pause motion" : "Resume motion");
  if (!active) {
    document.getAnimations().forEach((a) => a.cancel());
    $(".scene").removeAttribute("style");
    $(".glow").removeAttribute("style");
    $("#confessions").removeAttribute("style");
  }
  request();
}
motion.onclick = () => {
  paused = !paused;
  apply();
};
reduce.addEventListener("change", apply);
for (let i = 0; i < (innerWidth < 820 ? 14 : 38); i++) {
  const dot = document.createElement("i"),
    size = 0.7 + Math.random() * 2;
  dot.style.cssText =
    "left:" +
    Math.random() * 97 +
    "%;top:" +
    Math.random() * 100 +
    "%;width:" +
    size +
    "px;height:" +
    size +
    "px;animation-delay:-" +
    Math.random() * 10 +
    "s;animation-duration:" +
    (5 + Math.random() * 9) +
    "s;opacity:" +
    Math.random() * 0.7;
  $(".dust").append(dot);
}
$(".hero").onpointermove = (e) => {
  if (!active || e.pointerType !== "mouse") return;
  $(".glow").style.setProperty("--x", 55 + (e.clientX / innerWidth) * 30 + "%");
  $(".glow").style.setProperty(
    "--y",
    25 + (e.clientY / innerHeight) * 24 + "%",
  );
};
for (const a of document.querySelectorAll(".cta")) {
  a.onpointermove = (e) => {
    if (active && e.pointerType === "mouse") {
      const r = a.getBoundingClientRect();
      a.style.translate =
        ((e.clientX - r.left) / r.width - 0.5) * 10 +
        "px " +
        ((e.clientY - r.top) / r.height - 0.5) * 6 +
        "px";
    }
  };
  a.onpointerleave = () => (a.style.translate = "");
}
const trace = $("#trace");
trace.hidden = false;
trace.onclick = async () => {
  trace.disabled = true;
  const nodes = [...document.querySelectorAll(".nodes div")];
  nodes.forEach((n) => n.classList.remove("on"));
  for (const i of [0, 1, 2, 1, 0]) {
    nodes[i].classList.add("on");
    if (active && nodes[i].animate)
      nodes[i].animate(
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-7px)" },
          { transform: "translateY(0)" },
        ],
        550,
      );
    if (active) await new Promise((done) => setTimeout(done, 600));
  }
  trace.textContent = "Replay request →";
  $("#status").textContent =
    "Simulation complete. The reply streamed back through the server to your browser.";
  trace.disabled = false;
};
addEventListener("scroll", request, { passive: true });
addEventListener("resize", request);
addEventListener("load", request);
apply();
const menu = $("#menu");
menu.hidden = false;
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", open);
  $("nav").classList.toggle("expanded", open);
}
menu.onclick = () => {
  const open = menu.getAttribute("aria-expanded") !== "true";
  toggleMenu(open);
  if (open) $("nav a").focus();
};
document.addEventListener("click", (e) => {
  if (e.target !== menu) toggleMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest("header")) toggleMenu(false);
});
