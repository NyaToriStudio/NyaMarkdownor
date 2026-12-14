import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Check, ChevronRight, Menu } from "lucide-react";

export type AppMenuItem =
  | {
    type: "item";
    id: string;
    label: string;
    icon?: ReactNode;
    shortcut?: string;
    disabled?: boolean;
    /** Rendered as a check mark; the item is a menuitemcheckbox. */
    checked?: boolean;
    danger?: boolean;
    run: () => void | Promise<void>;
  }
  | { type: "separator"; id: string }
  | { type: "label"; id: string; label: string };

export type AppMenu = {
  id: string;
  label: string;
};

type AppMenuBarProps = {
  menus: readonly AppMenu[];
  /** Built on demand so the items reflect the state when the menu opens. */
  getItems: (menuId: string) => AppMenuItem[];
  ariaLabel: string;
  buttonTitle?: string;
  trailing?: ReactNode;
};

export function AppMenuBar({ menus, getItems, ariaLabel, buttonTitle, trailing }: AppMenuBarProps) {
  const [open, setOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string>(() => menus[0]?.id ?? "file");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && containerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const closeOnBlur = () => setOpen(false);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      const focusInside = Boolean(containerRef.current?.contains(document.activeElement));
      setOpen(false);
      if (focusInside) triggerRef.current?.focus();
    };

    window.addEventListener("pointerdown", closeOnOutsidePointer, true);
    window.addEventListener("keydown", closeOnEscape, true);
    window.addEventListener("blur", closeOnBlur);
    return () => {
      window.removeEventListener("pointerdown", closeOnOutsidePointer, true);
      window.removeEventListener("keydown", closeOnEscape, true);
      window.removeEventListener("blur", closeOnBlur);
    };
  }, [open]);

  const currentMenu = menus.find((menu) => menu.id === activeMenuId) ?? menus[0];
  const items = open && currentMenu ? getItems(currentMenu.id) : [];

  function runItem(item: Extract<AppMenuItem, { type: "item" }>) {
    if (item.disabled) return;
    setOpen(false);
    void item.run();
  }

  function focusFirstItemSoon() {
    window.requestAnimationFrame(() => itemsRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus());
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setOpen(true);
      focusFirstItemSoon();
    }
  }

  function handleCategoryKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = menus[(index + 1) % menus.length];
      if (next) setActiveMenuId(next.id);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = menus[(index - 1 + menus.length) % menus.length];
      if (prev) setActiveMenuId(prev.id);
    } else if (event.key === "ArrowRight" || event.key === "Enter") {
      event.preventDefault();
      focusFirstItemSoon();
    }
  }

  function handleItemsKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(itemsRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        buttons[(index + 1) % buttons.length]?.focus();
        break;
      case "ArrowUp":
        event.preventDefault();
        buttons[(index - 1 + buttons.length) % buttons.length]?.focus();
        break;
      case "Home":
        event.preventDefault();
        buttons[0]?.focus();
        break;
      case "End":
        event.preventDefault();
        buttons.at(-1)?.focus();
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  return (
    <div className="app-menu-compact" ref={containerRef}>
      <button
        ref={triggerRef}
        className={open ? "chrome-icon-button active" : "chrome-icon-button"}
        type="button"
        aria-label={ariaLabel}
        title={buttonTitle ?? ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
      >
        <Menu size={15} />
      </button>

      {open && (
        <div
          className="app-menu-popover"
          role="menu"
          aria-label={ariaLabel}
          onMouseDown={(event) => event.preventDefault()}
        >
          <div className="app-menu-categories" role="tablist" aria-orientation="vertical">
            {menus.map((menu, index) => {
              const active = menu.id === currentMenu?.id;
              return (
                <button
                  key={menu.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={active ? "app-menu-category active" : "app-menu-category"}
                  onPointerEnter={() => setActiveMenuId(menu.id)}
                  onClick={() => setActiveMenuId(menu.id)}
                  onKeyDown={(event) => handleCategoryKeyDown(event, index)}
                >
                  <span>{menu.label}</span>
                  <ChevronRight size={13} />
                </button>
              );
            })}
            {trailing && <div className="app-menu-popover-footer">{trailing}</div>}
          </div>

          <div
            ref={itemsRef}
            className="app-menu-items"
            role="menu"
            aria-label={currentMenu?.label ?? ariaLabel}
            onKeyDown={handleItemsKeyDown}
          >
            {items.map((item) => {
              if (item.type === "separator") return <div key={item.id} className="app-menu-separator" role="separator" />;
              if (item.type === "label") return <div key={item.id} className="app-menu-label" role="presentation">{item.label}</div>;

              const checkable = item.checked !== undefined;
              return (
                <button
                  key={item.id}
                  className={item.danger ? "app-menu-item danger" : "app-menu-item"}
                  type="button"
                  role={checkable ? "menuitemcheckbox" : "menuitem"}
                  aria-checked={checkable ? item.checked : undefined}
                  disabled={item.disabled}
                  onClick={() => runItem(item)}
                >
                  <span className="app-menu-item-icon" aria-hidden="true">
                    {checkable ? (item.checked ? <Check /> : null) : item.icon}
                  </span>
                  <span className="app-menu-item-label">{item.label}</span>
                  {item.shortcut && <kbd className="app-menu-item-shortcut">{item.shortcut}</kbd>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
