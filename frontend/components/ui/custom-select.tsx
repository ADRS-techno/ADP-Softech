"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type CustomSelectProps = {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  options: readonly string[];
  onChange: (value: string) => void;
  labelClassName?: string;
};

export function CustomSelect({
  id,
  label,
  value,
  placeholder,
  options,
  onChange,
  labelClassName = "block text-[11px] font-bold uppercase tracking-wider text-[#17647B]",
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const generatedId = useId();
  const labelId = `${id}-label-${generatedId}`;
  const listboxId = `${id}-listbox-${generatedId}`;

  const allItems = useMemo(
    () => [
      { value: "", label: placeholder },
      ...options.map((opt) => ({ value: opt, label: opt })),
    ],
    [options, placeholder],
  );

  const selectedIndex = Math.max(
    0,
    allItems.findIndex((item) => item.value === value),
  );
  const selectedLabel = allItems[selectedIndex]?.label ?? placeholder;
  const isSelectedValue = value !== "";

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  // Keep highlighted option visible when navigating with keyboard
  useEffect(() => {
    if (!isOpen) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, isOpen]);

  function openMenu() {
    setHighlightedIndex(selectedIndex);
    setIsOpen(true);
  }

  function selectIndex(index: number) {
    const item = allItems[index];
    if (!item) return;
    onChange(item.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    switch (event.key) {
      case "ArrowDown": {
        event.preventDefault();
        if (!isOpen) {
          openMenu();
        } else {
          setHighlightedIndex((prev) => (prev + 1) % allItems.length);
        }
        break;
      }
      case "ArrowUp": {
        event.preventDefault();
        if (!isOpen) {
          openMenu();
        } else {
          setHighlightedIndex(
            (prev) => (prev - 1 + allItems.length) % allItems.length,
          );
        }
        break;
      }
      case "Home": {
        if (isOpen) {
          event.preventDefault();
          setHighlightedIndex(0);
        }
        break;
      }
      case "End": {
        if (isOpen) {
          event.preventDefault();
          setHighlightedIndex(allItems.length - 1);
        }
        break;
      }
      case "Enter":
      case " ": {
        event.preventDefault();
        if (!isOpen) {
          openMenu();
        } else {
          selectIndex(highlightedIndex);
        }
        break;
      }
      case "Escape": {
        if (isOpen) {
          event.preventDefault();
          setIsOpen(false);
          triggerRef.current?.focus();
        }
        break;
      }
      case "Tab": {
        if (isOpen) {
          setIsOpen(false);
        }
        break;
      }
    }
  }

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <label id={labelId} className={labelClassName} htmlFor={id}>
        {label}
      </label>

      <div className="relative mt-1.5">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-labelledby={`${labelId} ${id}`}
          aria-activedescendant={
            isOpen ? `${listboxId}-option-${highlightedIndex}` : undefined
          }
          onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
          className={`flex w-full items-center justify-between gap-2 rounded-xl border py-2.5 pl-3.5 pr-3 text-left text-xs sm:text-sm outline-none transition-all duration-150 focus-visible:border-[oklch(39.8%_0.07_227.392)] focus-visible:bg-white focus-visible:ring-3 focus-visible:ring-[#DCEFF5] ${
            isOpen
              ? "border-[oklch(39.8%_0.07_227.392)] bg-white ring-3 ring-[#DCEFF5]"
              : isSelectedValue
                ? "border-[oklch(39.8%_0.07_227.392)]/60 bg-[#F1F8FB] font-semibold text-[#07394B] hover:border-[oklch(39.8%_0.07_227.392)]"
                : "border-[#DCE8ED] bg-[#F8FCFD] text-[#152B38] hover:border-[#9EC6D4] hover:bg-white"
          }`}
        >
          <span className="truncate">{selectedLabel}</span>
          <span
            aria-hidden="true"
            className={`shrink-0 transition-transform duration-150 ${
              isOpen ? "rotate-180 text-[#07394B]" : isSelectedValue ? "text-[#07394B]" : "text-[#607D8B]"
            }`}
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {isOpen && (
          <div
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            tabIndex={-1}
            className="absolute left-0 right-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-[#DCE8ED] bg-white p-1.5 shadow-lg"
            style={{
              boxShadow: "0 12px 28px -6px rgba(7, 57, 75, 0.14)",
            }}
          >
            {allItems.map((item, index) => {
              const isSelected = item.value === value;
              const isHighlighted = index === highlightedIndex;

              return (
                <button
                  key={`${item.value || "__all__"}`}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  id={`${listboxId}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={-1}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => selectIndex(index)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs sm:text-sm transition-colors ${
                    isSelected
                      ? isHighlighted
                        ? "bg-[#CFE9F2] font-semibold text-[#07394B]"
                        : "bg-[#DCEFF5] font-semibold text-[#07394B]"
                      : isHighlighted
                        ? "bg-[#F1F8FB] text-[#07394B]"
                        : "text-[#152B38] hover:bg-[#F1F8FB]"
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {isSelected && (
                    <svg
                      className="h-4 w-4 shrink-0 text-[oklch(39.8%_0.07_227.392)]"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
