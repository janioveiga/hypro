import { timing, shift, easing, motionMs } from '@/components/movement';
import {
  Children,
  isValidElement,
  useState,
  useId,
  useRef,
  useEffect,
  type ReactNode,
  type ComponentProps,
} from "react";
import { Check } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
type Props = Pick<
  ComponentProps<"button">,
  | "id"
  | "aria-label"
  | "aria-labelledby"
  | "aria-describedby"
  | "className"
  | "disabled"
  | "name"
  | "title"
> & {
  required?: boolean;
  defaultValue?: string;
  value?: string | number;
  children: ReactNode;
  onChange?: (event: {
    currentTarget: { value: string };
    target: { value: string };
  }) => void;
};
export function Choice({
  children,
  value: controlled,
  defaultValue,
  required,
  onChange,
  className = "",
  ...props
}: Props) {
  const [local, change] = useState(defaultValue ?? "");
  const value = controlled ?? local;
  const id = useId(),
    root = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null);
  const options = Children.toArray(children).flatMap((o) =>
    isValidElement<ComponentProps<"option">>(o)
      ? [
          {
            value: String(o.props.value ?? o.props.children),
            title: o.props.children,
            disabled: o.props.disabled,
          },
        ]
      : [],
  );
  const current = options.findIndex((o) => o.value === String(value));
  const [open, setOpen] = useState(false),
    [index, setIndex] = useState(0),
    [above, setAbove] = useState(false);
  useEffect(() => {
    if (!open) return;
    function close(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [open]);
  useEffect(() => {
    if (open)
      document
        .getElementById(id + "-" + index)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [open, index, id]);
  function show() {
    const box = button.current?.getBoundingClientRect();
    setAbove(Boolean(box && box.bottom > innerHeight - 300 && box.top > 260));
    setIndex(Math.max(0, current));
    setOpen(true);
  }
  function pick(i: number) {
    const o = options[i];
    if (!o || o.disabled) return;
    setOpen(false);
    button.current?.focus();
    button.current?.animate?.(
      [
        { backgroundColor: "var(--tint)" },
        { backgroundColor: "var(--surface)" },
      ],
      {
        duration: motionMs("data"), easing,
      },
    );
    change(o.value);
    const target = { value: o.value };
    onChange?.({ currentTarget: target, target });
  }
  return (
    <div
      ref={root}
      className="gb-choice"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      {props.name && <input type="hidden" name={props.name} value={value} />}
      <button
        {...props}
        aria-required={required}
        ref={button}
        className={className + " gb-trigger"}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? id + "-" + index : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
            button.current?.focus();
          }
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            if (!open) show();
            else
              setIndex(
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? options.length - 1
                    : Math.min(
                        options.length - 1,
                        Math.max(0, index + (e.key === "ArrowDown" ? 1 : -1)),
                      ),
              );
          }
          if (open && ["Enter", " "].includes(e.key)) {
            e.preventDefault();
            pick(index);
          }
          if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey) {
            const i = options.findIndex((o) =>
              String(o.title).toLowerCase().startsWith(e.key.toLowerCase()),
            );
            if (i >= 0) {
              if (!open) show();
              setIndex(i);
            }
          }
        }}
      >
        <span key={current}>
          {options[current]?.title ?? options[0]?.title ?? "Escolher"}
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            key="list"
            role="listbox"
            id={id}
            className={"gb-options " + (above ? "above" : "")}
            transition={timing("menu")}
            initial={{ opacity: 0, y: above ? shift() : -shift() }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: above ? shift() : -shift() }}
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((o, i) => (
              <div
                key={o.value}
                id={id + "-" + i}
                role="option"
                aria-selected={i === current}
                aria-disabled={o.disabled}
                data-focus={i === index}
                onClick={(e) => {
                  e.preventDefault();
                  pick(i);
                }}
              >
                {i === index && <motion.i aria-hidden="true" layoutId={id + "-focus"} className="option-focus" />}
                {o.title}
                {i === current && <Check size={18} />}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
