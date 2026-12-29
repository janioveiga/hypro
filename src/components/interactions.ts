import { easing, motionMs, shift } from "./movement";
const disclosures = new WeakMap<HTMLDetailsElement, Animation>();
const reduced = () => motionMs() === 0;
export function installInteractions() {
  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const summary = target?.closest("summary"),
      box = summary?.parentElement;
    if (
      !(box instanceof HTMLDetailsElement) ||
      e.defaultPrevented ||
      reduced() ||
      !box.animate ||
      target?.closest("button,input,a")
    )
      return;
    e.preventDefault();
    const running = disclosures.get(box);
    if (running) {
      running.reverse();
      return;
    }
    const closing = box.open;
    const floating = box.classList.contains("plans");
    const animateSize = !floating && !!shift();
    const start = animateSize ? box.offsetHeight : 0;
    box.open = !closing;
    const end = animateSize ? box.offsetHeight : 0;
    box.open = true;
    box.dataset.moving = "yes";
    const node = floating ? (box.querySelector("div") ?? box) : box;
    if (animateSize) box.style.overflow = "clip";
    const hidden = {
      opacity: floating ? 0 : 0.65,
      transform:
        floating && shift() ? "translateY(-" + shift() + "px)" : "none",
    };
    const visible = { opacity: 1, transform: "none" };
    const frames: Keyframe[] = closing ? [visible, hidden] : [hidden, visible];
    if (animateSize) {
      frames[0].height = start + "px";
      frames[1].height = end + "px";
    }
    const anim = node.animate(frames, {
      duration: motionMs(floating ? "menu" : "expand"),
      easing,
    });
    disclosures.set(box, anim);
    anim.onfinish = anim.oncancel = () => {
      box.open = anim.playbackRate < 0 ? closing : !closing;
      disclosures.delete(box);
      delete box.dataset.moving;
      if (animateSize) box.style.removeProperty("overflow");
    };
  });
  document.addEventListener("click", moveSelection, true);
}

// Capture the old position before React changes the selection. Measure relative
// to the group so jumping to the top of a form never offsets the slide.
const active = '[aria-pressed="true"],[aria-current="step"]';
const moving = new WeakMap<HTMLElement, Animation>();

function moveSelection(event: MouseEvent) {
  if (!shift() || !(event.target instanceof Element)) return;
  const item = event.target.closest<HTMLElement>(
    ".steps > button, button[aria-pressed]",
  );
  const group = item?.parentElement;
  // Appearance already has shared Framer markers. A multi-select or a chart
  // does not have a single selection to move.
  if (
    !item ||
    !group ||
    !item.animate ||
    item.matches(active) ||
    item.closest(".gb-appearance,.metrics-chart,.week,[data-multiple],[data-direct-selection]")
  )
    return;
  const siblings = Array.from(group.children).filter(
    (el) => el.matches(active) && !el.matches("[data-independent]"),
  );
  if (siblings.length !== 1 || item.hasAttribute("data-independent")) return;
  const last = siblings[0];
  const old = group.querySelector(".gb-slide") ?? last;
  const a = old.getBoundingClientRect();
  const origin = group.getBoundingClientRect();
  const color = getComputedStyle(old).backgroundColor;

  requestAnimationFrame(() => {
    if (
      !shift() ||
      !item.isConnected ||
      !item.matches(active) ||
      last.matches(active)
    )
      return;
    const b = item.getBoundingClientRect();
    if (!a.width || !a.height || !b.width || !b.height) return;
    const frame = group.getBoundingClientRect();
    const dx = a.left - origin.left - b.left + frame.left;
    const dy = a.top - origin.top - b.top + frame.top;
    moving.get(group)?.cancel();
    const marker = document.createElement("span");
    marker.className = "gb-slide";
    marker.setAttribute("aria-hidden", "true");
    item.append(marker);
    const animation = marker.animate(
      [
        {
          transform: `translate(${dx}px,${dy}px) scale(${a.width / b.width},${a.height / b.height})`,
          backgroundColor: color,
        },
        { transform: "none" },
      ],
      { duration: motionMs("page"), easing },
    );
    moving.set(group, animation);
    animation.oncancel = animation.onfinish = () => {
      marker.remove();
      if (moving.get(group) === animation) moving.delete(group);
    };
  });
}
