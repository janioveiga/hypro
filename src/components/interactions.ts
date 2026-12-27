// Preserve native disclosure semantics, including keyboard activation and programmatic closing.
const reduced = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
export const seconds = 0.36;
export function installInteractions() {
  document.documentElement.style.setProperty("--motion", seconds * 1000 + "ms");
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
    if (box.dataset.moving) return;
    const closing = box.open;
    const start = box.offsetHeight;
    box.open = !closing;
    const end = box.offsetHeight;
    box.open = true;
    box.dataset.moving = "yes";
    const floating = box.classList.contains("plans");
    const node = floating ? (box.querySelector("div") ?? box) : box;
    if (!floating) box.style.overflow = "clip";
    const anim = node.animate(
      floating
        ? [
            { opacity: 0, transform: "translateY(-8px)" },
            { opacity: 1, transform: "none" },
          ]
        : [{ height: start + "px" }, { height: end + "px" }],
      {
        duration: seconds * 1000,
        easing: "ease-in-out",
        direction: floating && closing ? "reverse" : "normal",
      },
    );
    anim.onfinish = anim.oncancel = () => {
      if (closing) box.open = false;
      delete box.dataset.moving;
      box.style.removeProperty("overflow");
    };
  });
  // Move the selection between siblings without changing layout.
  document.addEventListener(
    "click",
    (e) => {
      const item =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>(
              'button[aria-pressed="false"],button[role="radio"]',
            )
          : null;
      if (!item || reduced() || !item.animate || item.closest(".gb-appearance"))
        return;
      const last = item.parentElement?.querySelector<HTMLElement>(
        ':scope > button:is([aria-pressed="true"],[aria-checked="true"])',
      );
      if (
        !last ||
        last === item ||
        item.parentElement?.querySelectorAll(':scope > [aria-pressed="true"]')
          .length !== 1
      )
        return;
      const a = last.getBoundingClientRect(),
        b = item.getBoundingClientRect();
      requestAnimationFrame(() => {
        if (
          !item.isConnected ||
          last.getAttribute("aria-pressed") === "true" ||
          item.getAttribute("aria-pressed") !== "true"
        )
          return;
        const marker = document.createElement("span");
        marker.className = "gb-slide";
        marker.setAttribute("aria-hidden", "true");
        item.append(marker);
        const action = marker.animate(
          [
            {
              transform:
                "translate(" +
                (a.x - b.x) +
                "px," +
                (a.y - b.y) +
                "px) scaleX(" +
                a.width / b.width +
                ")",
              opacity: 0.65,
            },
            { transform: "none", opacity: 0 },
          ],
          { duration: seconds * 1000, easing: "ease-in-out" },
        );
        action.onfinish = action.oncancel = () => marker.remove();
      });
    },
    true,
  );
}
