"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { appInputStyle, FormField } from "@/components/ui/AppPrimitives";
import { APP_SHELL } from "@/lib/theme";

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const selectStyle = { ...appInputStyle, colorScheme: "dark" as const };

function DarkSelect({
  label,
  value,
  placeholder,
  options,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        style={{
          ...selectStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          cursor: "pointer",
          textAlign: "left",
          color: current ? APP_SHELL.textPrimary : APP_SHELL.textMuted,
        }}
      >
        <span>{current?.label ?? placeholder}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={label}
          style={{
            position: "absolute",
            zIndex: 40,
            top: "calc(100% + 6px)",
            left: 0,
            right: 0,
            margin: 0,
            padding: "6px",
            listStyle: "none",
            background: "#161412",
            color: "#F0EDE8",
            border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: "12px",
            maxHeight: "240px",
            overflowY: "auto",
            boxShadow: "0 16px 40px rgba(0,0,0,0.5)",
          }}
        >
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                className="event-menu-option"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        tabIndex={-1}
        aria-hidden="true"
        required
        value={value}
        onChange={() => {}}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: 0,
          pointerEvents: "none",
        }}
      />
    </div>
  );
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function polar(index: number, radius: number) {
  const angle = (index / 12) * Math.PI * 2 - Math.PI / 2;
  return {
    x: 140 + Math.cos(angle) * radius,
    y: 140 + Math.sin(angle) * radius,
  };
}

export function EventScheduleFields({
  dateLabel,
  timeLabel,
}: {
  dateLabel: string;
  timeLabel: string;
}) {
  const thisYear = new Date().getFullYear();
  const years = useMemo(
    () => Array.from({ length: 7 }, (_, index) => thisYear - 1 + index),
    [thisYear]
  );
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [hour, setHour] = useState<number | null>(null);
  const [minute, setMinute] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"hour" | "minute">("hour");
  const [draftHour, setDraftHour] = useState<number | null>(null);

  const maxDay = month && year ? daysInMonth(Number(year), Number(month)) : 31;
  const startDate =
    day && month && year && Number(day) <= maxDay
      ? `${year}-${pad(Number(month))}-${pad(Number(day))}`
      : "";
  const startTime = hour != null && minute != null ? `${pad(hour)}:${pad(minute)}` : "";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const openClock = () => {
    setDraftHour(hour);
    setStep("hour");
    setOpen(true);
  };

  const chooseHour = (value: number) => {
    setDraftHour(value);
    setStep("minute");
  };

  const chooseMinute = (value: number) => {
    if (draftHour == null) return;
    setHour(draftHour);
    setMinute(value);
    setOpen(false);
  };

  const activeIndex = step === "hour" && draftHour != null ? draftHour % 12 : null;

  return (
    <>
      <style>{`
        .event-menu-option {
          width: 100%;
          text-align: left;
          background: transparent;
          color: #F0EDE8;
          border: none;
          border-radius: 8px;
          padding: 8px 10px;
          cursor: pointer;
          font: inherit;
          font-size: 14px;
        }
        .event-menu-option:hover { background: rgba(255,255,255,0.08); }
        .event-menu-option[aria-selected="true"] { background: rgba(196,92,62,0.35); }
      `}</style>
      <FormField label={dateLabel} style={{ marginBottom: "14px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "0.8fr 1.4fr 1fr", gap: "8px" }}>
          <DarkSelect
            label="Día"
            value={day}
            placeholder="Día"
            options={Array.from({ length: maxDay }, (_, index) => {
              const value = String(index + 1);
              return { value, label: value };
            })}
            onChange={setDay}
          />
          <DarkSelect
            label="Mes"
            value={month}
            placeholder="Mes"
            options={MONTHS.map((name, index) => ({
              value: String(index + 1),
              label: name,
            }))}
            onChange={(next) => {
              setMonth(next);
              if (day && year && next && Number(day) > daysInMonth(Number(year), Number(next))) {
                setDay("");
              }
            }}
          />
          <DarkSelect
            label="Año"
            value={year}
            placeholder="Año"
            options={years.map((value) => ({ value: String(value), label: String(value) }))}
            onChange={(next) => {
              setYear(next);
              if (day && month && next && Number(day) > daysInMonth(Number(next), Number(month))) {
                setDay("");
              }
            }}
          />
        </div>
        <input type="hidden" name="startDate" value={startDate} />
      </FormField>

      <FormField label={timeLabel} style={{ marginBottom: "0" }}>
        <input
          name="startTime"
          required
          value={startTime}
          onChange={() => {}}
          placeholder="--:--"
          aria-label="Hora en formato de 24 horas"
          onClick={openClock}
          onKeyDown={(event) => {
            if (event.key === "Tab") return;
            event.preventDefault();
            if (event.key === "Enter" || event.key === " ") openClock();
          }}
          style={{ ...appInputStyle, cursor: "pointer" }}
        />
      </FormField>

      {open && (
        <div
          role="presentation"
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(0,0,0,0.62)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={step === "hour" ? "Elige la hora" : "Elige los minutos"}
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "min(360px, 100%)",
              borderRadius: "24px",
              padding: "22px 22px 18px",
              background: "rgba(22,20,18,0.94)",
              border: "1px solid rgba(255,255,255,0.12)",
              boxShadow: "0 28px 70px rgba(0,0,0,0.55)",
              color: "#F0EDE8",
            }}
          >
            <div style={{ textAlign: "center", marginBottom: "14px" }}>
              <div
                style={{
                  fontSize: "13px",
                  letterSpacing: "0.04em",
                  color: "rgba(240,237,232,0.62)",
                }}
              >
                {step === "hour" ? "Elige la hora" : "Elige los minutos"}
              </div>
              <button
                type="button"
                onClick={() => setStep("hour")}
                style={{
                  marginTop: "6px",
                  background: "transparent",
                  border: "none",
                  color: "#F0EDE8",
                  fontSize: "28px",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  cursor: "pointer",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span style={{ color: step === "hour" ? "#C45C3E" : "#F0EDE8" }}>
                  {draftHour == null ? "--" : pad(draftHour)}
                </span>
                <span>:</span>
                <span style={{ color: step === "minute" ? "#C45C3E" : "#F0EDE8" }}>
                  {step === "hour" && minute != null ? pad(minute) : "--"}
                </span>
              </button>
            </div>

            <div
              style={{ position: "relative", width: "280px", height: "280px", margin: "0 auto" }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "50%",
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              />
              {activeIndex != null && (
                <svg
                  width="280"
                  height="280"
                  style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                >
                  <line
                    x1="140"
                    y1="140"
                    x2={polar(activeIndex, step === "hour" ? 108 : 104).x}
                    y2={polar(activeIndex, step === "hour" ? 108 : 104).y}
                    stroke="#C45C3E"
                    strokeWidth="2"
                  />
                </svg>
              )}
              <div
                style={{
                  position: "absolute",
                  left: "140px",
                  top: "140px",
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "#C45C3E",
                  transform: "translate(-50%, -50%)",
                }}
              />
              {step === "hour"
                ? Array.from({ length: 12 }, (_, index) => {
                    const inner = index === 0 ? 12 : index;
                    const outer = index === 0 ? 0 : index + 12;
                    return (
                      <span key={index}>
                        <ClockNumber
                          value={inner}
                          point={polar(index, 72)}
                          selected={draftHour === inner}
                          onPick={chooseHour}
                        />
                        <ClockNumber
                          value={outer}
                          point={polar(index, 112)}
                          selected={draftHour === outer}
                          onPick={chooseHour}
                        />
                      </span>
                    );
                  })
                : Array.from({ length: 12 }, (_, index) => {
                    const value = index * 5;
                    return (
                      <ClockNumber
                        key={value}
                        value={value}
                        point={polar(index, 108)}
                        selected={false}
                        onPick={chooseMinute}
                        label={pad(value)}
                      />
                    );
                  })}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  background: "transparent",
                  border: "1px solid rgba(255,255,255,0.16)",
                  color: "#F0EDE8",
                  borderRadius: "12px",
                  padding: "8px 14px",
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ClockNumber({
  value,
  point,
  selected,
  onPick,
  label,
}: {
  value: number;
  point: { x: number; y: number };
  selected: boolean;
  onPick: (value: number) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(value)}
      aria-label={label ?? pad(value)}
      style={{
        position: "absolute",
        left: point.x,
        top: point.y,
        width: "36px",
        height: "36px",
        transform: "translate(-50%, -50%)",
        borderRadius: "50%",
        border: "none",
        background: selected ? "#C45C3E" : "transparent",
        color: selected ? "#090807" : "#F0EDE8",
        fontWeight: 700,
        fontSize: "13px",
        cursor: "pointer",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {label ?? pad(value)}
    </button>
  );
}
