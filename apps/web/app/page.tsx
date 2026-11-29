"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Profile = {
  hour: number;
  co2e_g_per_kwh: number;
  water_l_per_kwh: number;
  renewable_share: number;
};
type Region = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  cpu_cores: number;
  gpu_units: number;
  memory_gib: number;
  pue: number;
  profiles: Profile[];
};
type Job = {
  id: string;
  name: string;
  priority: number;
  cpu_cores: number;
  gpu_units: number;
  memory_gib: number;
  duration_hours: number;
  release_hour: number;
  deadline_hour: number;
  energy_kwh_per_hour: number;
  allowed_regions: string[];
};
type Dataset = {
  title: string;
  provenance: string;
  horizon_hours: number;
  regions: Region[];
  workloads: Job[];
};
type Assignment = {
  workload_id: string;
  workload_name: string;
  region_id: string;
  region_name: string;
  start_hour: number;
  finish_hour: number;
  delay_hours: number;
  energy_kwh: number;
  co2e_g: number;
  water_l: number;
  reason: string;
};
type Result = {
  policy: string;
  impact: string;
  assignments: Assignment[];
  unscheduled_ids: string[];
  metrics: {
    scheduled: number;
    unscheduled: number;
    deadline_satisfaction_pct: number;
    energy_kwh: number;
    facility_energy_kwh: number;
    co2e_kg: number;
    water_l: number;
    mean_delay_hours: number;
  };
  capacity_valid: boolean;
  provenance: string;
};
type Run = { id: string; created_at: string; result: Result };
type View =
  | "overview"
  | "grid"
  | "schedule"
  | "optimization"
  | "experiments"
  | "methodology";
type Strategy =
  | "carbon"
  | "earliest_deadline"
  | "priority"
  | "load_balanced"
  | "carbon_temporal"
  | "carbon_spatial";
const strategyNames: Record<Strategy, string> = {
  carbon: "Carbon aware · hybrid",
  earliest_deadline: "Earliest deadline first",
  priority: "Priority based",
  load_balanced: "Load balanced",
  carbon_temporal: "Carbon aware · temporal",
  carbon_spatial: "Carbon aware · spatial",
};

const nav: { id: View; label: string; icon: string; group: string }[] = [
  {
    id: "overview",
    label: "Operations overview",
    icon: "◫",
    group: "OBSERVATORY",
  },
  { id: "grid", label: "Grid intelligence", icon: "⌁", group: "OBSERVATORY" },
  {
    id: "schedule",
    label: "Schedule observatory",
    icon: "▤",
    group: "WORKLOADS",
  },
  {
    id: "optimization",
    label: "Optimization lab",
    icon: "⌘",
    group: "WORKLOADS",
  },
  { id: "experiments", label: "Experiments", icon: "◷", group: "RESEARCH" },
  { id: "methodology", label: "Methodology", icon: "≋", group: "RESEARCH" },
];
const fmt = (n: number, digits = 1) =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(n);
const hourLabel = (h: number) => `H+${String(h).padStart(2, "0")}`;

function Glyph({ name }: { name: string }) {
  return (
    <span className="glyph" aria-hidden="true">
      {name}
    </span>
  );
}
function MiniSpark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values),
    min = Math.min(...values),
    points = values
      .map(
        (v, i) =>
          `${(i / (values.length - 1)) * 100},${37 - ((v - min) / (max - min || 1)) * 30}`,
      )
      .join(" ");
  return (
    <svg
      className="spark"
      viewBox="0 0 100 42"
      preserveAspectRatio="none"
      role="img"
      aria-label="48-hour profile"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.7"
        vectorEffect="non-scaling-stroke"
      />
      <line x1="0" y1="40" x2="100" y2="40" stroke="#263441" strokeWidth=".7" />
    </svg>
  );
}
function Topology({
  regions,
  selected,
  onSelect,
  impact,
}: {
  regions: Region[];
  selected: string;
  onSelect: (id: string) => void;
  impact: "carbon" | "water";
}) {
  const pts = regions.map((r) => ({
    r,
    x: ((r.longitude + 180) / 360) * 660 + 28,
    y: ((85 - r.latitude) / 170) * 290 + 20,
  }));
  const intensity = (r: Region) =>
    impact === "water"
      ? (r.profiles[6]?.water_l_per_kwh ?? 0)
      : (r.profiles[6]?.co2e_g_per_kwh ?? 0);
  const values = regions.map(intensity),
    low = Math.min(...values),
    high = Math.max(...values);
  const tint = (value: number) =>
    value <= low + (high - low) / 3
      ? "#42d9a1"
      : value <= low + (2 * (high - low)) / 3
        ? "#f4be62"
        : "#f16d72";
  return (
    <div className="topology-wrap">
      <div className="map-label top-left">
        <span className="live-dot" />
        SCHEMATIC NETWORK<span className="divider">/</span>48 HORIZON
      </div>
      <div className="map-label top-right">
        REGIONAL COORDINATES · SYNTHETIC SCENARIO
      </div>
      <svg
        className="topology"
        viewBox="0 0 720 340"
        role="img"
        aria-label="Schematic multi-region infrastructure network with clickable regional nodes"
      >
        <defs>
          <pattern
            id="dots"
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r=".7" fill="#3a4a57" opacity=".46" />
          </pattern>
          <radialGradient id="wash">
            <stop stopColor="#142838" stopOpacity=".9" />
            <stop offset="1" stopColor="#0a1119" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="720" height="340" fill="url(#dots)" />
        <ellipse cx="364" cy="182" rx="275" ry="155" fill="url(#wash)" />
        {pts.map((p, i) =>
          pts.slice(i + 1).map((q, j) => {
            const path = `M ${p.x} ${p.y} Q ${(p.x + q.x) / 2} ${(p.y + q.y) / 2 - 38} ${q.x} ${q.y}`;
            return (
              <g key={`${p.r.id}-${q.r.id}`}>
                <path
                  d={path}
                  fill="none"
                  stroke="#40515f"
                  strokeWidth="1"
                  strokeDasharray="3 7"
                  opacity=".78"
                />
                <circle r="2.5" fill="#609dff">
                  <animateMotion
                    dur={`${8 + i + j}s`}
                    repeatCount="indefinite"
                    path={path}
                  />
                </circle>
              </g>
            );
          }),
        )}
        {pts.map(({ r, x, y }, i) => {
          const value = intensity(r),
            color = tint(value),
            unit = impact === "carbon" ? "gCO₂e/kWh" : "L/kWh";
          return (
            <g
              key={r.id}
              onClick={() => onSelect(r.id)}
              tabIndex={0}
              role="button"
              aria-label={`Inspect ${r.name}, ${fmt(value, impact === "carbon" ? 0 : 2)} ${unit}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect(r.id);
              }}
              className="map-node"
            >
              <circle
                cx={x}
                cy={y}
                r={selected === r.id ? 25 : 19}
                fill={color}
                opacity=".08"
              />
              <circle
                cx={x}
                cy={y}
                r={selected === r.id ? 13 : 10}
                fill="#0d1721"
                stroke={color}
                strokeWidth="1.5"
              />
              <circle cx={x} cy={y} r="3.5" fill={color} />
              <circle
                cx={x}
                cy={y}
                r="16"
                fill="transparent"
                stroke={color}
                opacity=".2"
              >
                <animate
                  attributeName="r"
                  values="12;22;12"
                  dur={`${4 + i}s`}
                  repeatCount="indefinite"
                />
              </circle>
              <text x={x + 17} y={y - 7} className="node-name">
                {r.id.toUpperCase()}
              </text>
              <text x={x + 17} y={y + 7} className="node-meta">
                {fmt(value, impact === "carbon" ? 0 : 2)} {unit}
              </text>
            </g>
          );
        })}
        <path d="M 18 316 H 702" stroke="#243441" />
        <text x="22" y="332" className="map-meta">
          LOWER IMPACT · GREEN
        </text>
        <text x="348" y="332" className="map-meta">
          RELATIVE PROFILE AT H+06
        </text>
        <text x="586" y="332" className="map-meta">
          HIGHER · CORAL
        </text>
      </svg>
    </div>
  );
}
function ProfileChart({
  regions,
  impact,
}: {
  regions: Region[];
  impact: "carbon" | "water";
}) {
  const colors = ["#42d9a1", "#609dff", "#f4be62", "#a393ff"];
  const series = regions.map((r) => ({
    r,
    values: r.profiles
      .slice(0, 48)
      .map((p) => (impact === "water" ? p.water_l_per_kwh : p.co2e_g_per_kwh)),
  }));
  const all = series.flatMap((s) => s.values),
    min = Math.min(...all),
    max = Math.max(...all);
  const x = (i: number) => 42 + (i / 47) * 720,
    y = (v: number) => 168 - ((v - min) / (max - min || 1)) * 130;
  return (
    <svg
      className="profile-chart"
      viewBox="0 0 790 218"
      role="img"
      aria-label={`Regional ${impact} intensity over 48 simulated hours`}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((f, i) => (
        <g key={i}>
          <line
            x1="42"
            x2="770"
            y1={168 - f * 130}
            y2={168 - f * 130}
            stroke="#24323e"
            strokeDasharray="2 5"
          />
          <text x="4" y={172 - f * 130} className="axis-label">
            {fmt(min + (max - min) * f, 0)}
          </text>
        </g>
      ))}
      {[0, 12, 24, 36, 47].map((h) => (
        <g key={h}>
          <line
            x1={x(h)}
            x2={x(h)}
            y1="30"
            y2="168"
            stroke="#263441"
            strokeDasharray="2 5"
          />
          <text x={x(h)} y="192" textAnchor="middle" className="axis-label">
            {hourLabel(h)}
          </text>
        </g>
      ))}
      {series.map((s, si) => (
        <polyline
          key={s.r.id}
          points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
          fill="none"
          stroke={colors[si % colors.length]}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
function IconButton({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className="icon-button"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function Home() {
  const [dataset, setDataset] = useState<Dataset | null>(null),
    [runs, setRuns] = useState<Run[]>([]),
    [baseline, setBaseline] = useState<Result | null>(null),
    [optimized, setOptimized] = useState<Result | null>(null);
  const [view, setView] = useState<View>("overview"),
    [impact, setImpact] = useState<"carbon" | "water">("carbon"),
    [strategy, setStrategy] = useState<Strategy>("carbon"),
    [selectedRegion, setSelectedRegion] = useState("nordic-west"),
    [busy, setBusy] = useState(false),
    [apiError, setApiError] = useState(""),
    [query, setQuery] = useState(""),
    [commandOpen, setCommandOpen] = useState(false);
  const autoStarted = useRef(false),
    previousImpact = useRef<"carbon" | "water">("carbon");
  const region =
    dataset?.regions.find((r) => r.id === selectedRegion) ??
    dataset?.regions[0];
  const load = useCallback(async () => {
    try {
      const [d, r] = await Promise.all([
        fetch("/api/v1/demo", { cache: "no-store" }),
        fetch("/api/v1/simulations", { cache: "no-store" }),
      ]);
      if (!d.ok)
        throw new Error(
          "CarbonShift API is unavailable. Start it with `make dev`.",
        );
      setDataset(await d.json());
      if (r.ok) setRuns(await r.json());
    } catch (e) {
      setApiError(
        e instanceof Error ? e.message : "Could not connect to the local API.",
      );
    }
  }, []);
  const runComparison = useCallback(async () => {
    setBusy(true);
    setApiError("");
    try {
      const run = async (policy: string) => {
        const response = await fetch("/api/v1/simulations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ policy, impact }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(
            body?.error?.message ?? `Simulation failed (${response.status}).`,
          );
        }
        return (await response.json()) as Run;
      };
      const b = await run("baseline"),
        o = await run(strategy);
      setBaseline(b.result);
      setOptimized(o.result);
      setRuns((prev) => [
        o,
        b,
        ...prev.filter((x) => x.id !== o.id && x.id !== b.id),
      ]);
    } catch (e) {
      setApiError(e instanceof Error ? e.message : "The comparison failed.");
    } finally {
      setBusy(false);
    }
  }, [impact, strategy]);
  const runOptimization = useCallback(async () => {
    setBusy(true);
    setApiError("");
    try {
      const response = await fetch("/api/v1/optimizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ impact }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          body?.error?.message ?? `Optimization failed (${response.status}).`,
        );
      }
      const record = (await response.json()) as Run;
      setOptimized(record.result);
      setRuns((prev) => [record, ...prev.filter((x) => x.id !== record.id)]);
    } catch (e) {
      setApiError(
        e instanceof Error ? e.message : "The CP-SAT optimization failed.",
      );
    } finally {
      setBusy(false);
    }
  }, [impact]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (dataset && !autoStarted.current) {
      autoStarted.current = true;
      const timer = window.setTimeout(() => void runComparison(), 0);
      return () => window.clearTimeout(timer);
    }
  }, [dataset, runComparison]);
  useEffect(() => {
    if (!dataset || previousImpact.current === impact) return;
    previousImpact.current = impact;
    const timer = window.setTimeout(() => void runComparison(), 0);
    return () => window.clearTimeout(timer);
  }, [dataset, impact, runComparison]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
      if (e.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  const difference =
    baseline && optimized
      ? impact === "water"
        ? baseline.metrics.water_l - optimized.metrics.water_l
        : baseline.metrics.co2e_kg - optimized.metrics.co2e_kg
      : null;
  const relative =
    baseline && optimized
      ? impact === "water"
        ? baseline.metrics.water_l
        : baseline.metrics.co2e_kg
      : null;
  const pageTitle =
    nav.find((n) => n.id === view)?.label ?? "Operations overview";
  const doExport = () => {
    if (!optimized) return;
    const header =
      "workload_id,workload_name,region_id,start_hour,finish_hour,delay_hours,energy_kwh,co2e_g,water_l,reason";
    const rows = optimized.assignments.map((a) =>
      [
        a.workload_id,
        `"${a.workload_name.replaceAll('"', '""')}"`,
        a.region_id,
        a.start_hour,
        a.finish_hour,
        a.delay_hours,
        a.energy_kwh,
        a.co2e_g,
        a.water_l,
        `"${a.reason}"`,
      ].join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "carbonshift-schedule.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <path
                d="M16 3 6 19h8l-1 10 13-18h-9l2-8Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M5 24h5M22 7h5"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          </div>
          <div>
            <strong>
              carbon<span>shift</span>
            </strong>
            <small>RESEARCH PLATFORM</small>
          </div>
          <IconButton
            label="Collapse navigation"
            onClick={() => document.body.classList.toggle("nav-collapsed")}
          >
            <Glyph name="‹" />
          </IconButton>
        </div>
        <div className="workspace-select">
          <span className="workspace-dot" />
          DEMO ENVIRONMENT<span className="chevron">⌄</span>
        </div>
        {(["OBSERVATORY", "WORKLOADS", "RESEARCH"] as const).map((group) => (
          <div className="nav-group" key={group}>
            <div className="nav-caption">{group}</div>
            {nav
              .filter((n) => n.group === group)
              .map((n) => (
                <button
                  key={n.id}
                  className={`nav-item ${view === n.id ? "active" : ""}`}
                  onClick={() => setView(n.id)}
                >
                  <Glyph name={n.icon} />
                  <span>{n.label}</span>
                  {n.id === "experiments" && runs.length > 0 && (
                    <b>{runs.length}</b>
                  )}
                </button>
              ))}
          </div>
        ))}
        <div className="sidebar-foot">
          <div className="service-state">
            <span className="live-dot" />
            <span>LOCAL SERVICES</span>
            <strong>HEALTHY</strong>
          </div>
          <button className="nav-item" onClick={() => setView("methodology")}>
            <Glyph name="?" />
            <span>Documentation</span>
          </button>
          <div className="user">
            <div className="user-avatar">CS</div>
            <div>
              <strong>Research workspace</strong>
              <small>Local · offline capable</small>
            </div>
            <span className="more">···</span>
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>CarbonShift</span>
            <span className="crumb-slash">/</span>
            <strong>{pageTitle}</strong>
            <span className="env-pill">DEMO</span>
          </div>
          <div className="top-actions">
            <button
              className="search-trigger"
              onClick={() => setCommandOpen(true)}
            >
              <Glyph name="⌕" />
              <span>Jump to…</span>
              <kbd>⌘ K</kbd>
            </button>
            <div className="top-separator" />
            <button className="time-select" title="Scenario horizon">
              ◷ <span>48 hour window</span>
              <span className="chevron">⌄</span>
            </button>
            <button className="avatar-small" title="Research workspace">
              R
            </button>
          </div>
        </header>
        <div className="content">
          <div className="page-head">
            <div>
              <div className="eyebrow">
                <span className="live-dot" />
                DETERMINISTIC SCENARIO · V1.0
              </div>
              <h1>
                {view === "overview" ? (
                  <>
                    Computing in sync
                    <br className="desktop-break" /> with the grid.
                  </>
                ) : (
                  pageTitle
                )}
              </h1>
              <p>
                {view === "overview"
                  ? "A live research environment for workloads, regional electricity profiles, and infrastructure constraints."
                  : view === "grid"
                    ? "Inspect the environmental shape of electricity across modeled regions and time."
                    : view === "schedule"
                      ? "Every placement, delay, and constraint in the selected scheduling run."
                      : view === "optimization"
                        ? "Compare operational outcomes against the environmental objective."
                        : view === "experiments"
                          ? "Saved, reproducible outputs from the CarbonShift scheduling engine."
                          : "Assumptions, units, and provenance behind every modeled result."}
              </p>
            </div>
            <div className="page-actions">
              <button
                className="button subtle"
                onClick={doExport}
                disabled={!optimized}
              >
                ↓ <span>Export schedule</span>
              </button>
              <button
                className="button primary"
                onClick={runComparison}
                disabled={busy || !dataset}
              >
                <span className={busy ? "spinner" : "play-icon"}>
                  {busy ? "" : "▶"}
                </span>
                {busy ? "Simulating…" : "Run comparison"}
              </button>
            </div>
          </div>
          {apiError && (
            <div className="error-banner">
              <span>!</span>
              {apiError}
              <button onClick={load}>Retry connection</button>
            </div>
          )}
          {!dataset && (
            <div className="loading-panel">
              <span className="spinner" /> Loading the local demonstration
              scenario…
            </div>
          )}
          {dataset && (
            <>
              <div className="provenance-strip">
                <span className="provenance-tag">SYNTHETIC INPUTS</span>
                <span>{dataset.provenance}</span>
                <button onClick={() => setView("methodology")}>
                  PROVENANCE ↗
                </button>
              </div>
              <section
                className="kpi-row"
                aria-label="Computed comparison metrics"
              >
                <article className="kpi">
                  <div className="kpi-label">
                    COMPLETED WORKLOADS{" "}
                    <span title="Actual jobs scheduled by the Rust engine">
                      ⓘ
                    </span>
                  </div>
                  <div className="kpi-value">
                    {optimized ? optimized.metrics.scheduled : "—"}
                    <small> / {dataset.workloads.length}</small>
                  </div>
                  <div className="kpi-foot">
                    {optimized
                      ? `${optimized.metrics.unscheduled} unscheduled within constraints`
                      : "Run the scenario to compute results"}
                  </div>
                  <div className="kpi-bar">
                    <i
                      style={{
                        width: `${optimized ? optimized.metrics.deadline_satisfaction_pct : 0}%`,
                      }}
                    />
                  </div>
                </article>
                <article className="kpi">
                  <div className="kpi-label">
                    DEADLINE SATISFACTION{" "}
                    <span title="Scheduled jobs / total jobs">ⓘ</span>
                  </div>
                  <div className="kpi-value">
                    {optimized
                      ? `${fmt(optimized.metrics.deadline_satisfaction_pct, 0)}%`
                      : "—"}
                  </div>
                  <div className="kpi-foot">
                    Feasible completion by deadline
                  </div>
                  <div className="kpi-mark success">⌁</div>
                </article>
                <article className="kpi">
                  <div className="kpi-label">
                    FACILITY ENERGY{" "}
                    <span title="IT energy multiplied by regional power usage effectiveness">
                      ⓘ
                    </span>
                  </div>
                  <div className="kpi-value">
                    {optimized
                      ? fmt(optimized.metrics.facility_energy_kwh)
                      : "—"}
                    <small> kWh</small>
                  </div>
                  <div className="kpi-foot">
                    IT {optimized ? fmt(optimized.metrics.energy_kwh) : "—"} kWh
                    · PUE adjusted
                  </div>
                </article>
                <article className="kpi impact-kpi">
                  <div className="kpi-label">
                    {impact === "carbon"
                      ? "CLIMATE IMPACT"
                      : "WATER CONSUMPTION"}{" "}
                    <span title="Calculated from simulated facility electricity and the selected regional profile">
                      ⓘ
                    </span>
                  </div>
                  <div className="kpi-value">
                    {optimized
                      ? impact === "carbon"
                        ? fmt(optimized.metrics.co2e_kg)
                        : fmt(optimized.metrics.water_l, 1)
                      : "—"}
                    <small> {impact === "carbon" ? "kg CO₂e" : "L"}</small>
                  </div>
                  <div className="kpi-foot">
                    {difference === null
                      ? "Awaiting paired baseline run"
                      : `${difference >= 0 ? "−" : "+"}${fmt(Math.abs(difference))} ${impact === "carbon" ? "kg CO₂e" : "L"} vs baseline`}
                  </div>
                  <div
                    className={`delta ${difference === null ? "neutral" : difference >= 0 ? "good" : "bad"}`}
                  >
                    {difference === null
                      ? "—"
                      : `${difference >= 0 ? "↓" : "↑"} ${relative ? fmt((Math.abs(difference) / relative) * 100, 1) : 0}%`}
                  </div>
                </article>
              </section>
              <section className="overview-grid">
                <article className="panel map-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">
                        REGIONAL INFRASTRUCTURE
                      </div>
                      <h2>Grid intelligence</h2>
                    </div>
                    <div className="panel-controls">
                      <label className="select-wrap">
                        <span className="sr-only">
                          Environmental impact layer
                        </span>
                        <select
                          value={impact}
                          onChange={(e) =>
                            setImpact(e.target.value as "carbon" | "water")
                          }
                        >
                          <option value="carbon">
                            Climate impact · gCO₂e/kWh
                          </option>
                          <option value="water">Water use · L/kWh</option>
                        </select>
                      </label>
                      <IconButton
                        label="Refresh scenario results"
                        onClick={runComparison}
                      >
                        <Glyph name="↻" />
                      </IconButton>
                    </div>
                  </div>
                  <Topology
                    regions={dataset.regions}
                    selected={selectedRegion}
                    onSelect={setSelectedRegion}
                    impact={impact}
                  />
                  <div className="map-foot">
                    <span>
                      <i className="key-dot green" />
                      LOWER IMPACT
                    </span>
                    <span>
                      <i className="key-dot amber" />
                      MODERATE
                    </span>
                    <span>
                      <i className="key-dot coral" />
                      HIGHER IMPACT
                    </span>
                    <span className="map-foot-right">
                      NODE COLOR · {impact === "carbon" ? "gCO₂e/kWh" : "L/kWh"}
                    </span>
                  </div>
                </article>
                <article className="panel region-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">REGION INSPECTOR</div>
                      <h2>{region?.name ?? "Regional profile"}</h2>
                    </div>
                    <span className="region-code">
                      {region?.id.toUpperCase()}
                    </span>
                  </div>
                  <div className="region-impact">
                    <div>
                      <small>PROFILE AT H+06</small>
                      <strong>
                        {region
                          ? fmt(
                              impact === "carbon"
                                ? region.profiles[6].co2e_g_per_kwh
                                : region.profiles[6].water_l_per_kwh,
                            )
                          : "—"}
                      </strong>
                      <span>
                        {impact === "carbon" ? "gCO₂e / kWh" : "L / kWh"}
                      </span>
                    </div>
                    <span className={`impact-symbol ${impact}`}>
                      {impact === "carbon" ? "CO₂" : "H₂O"}
                    </span>
                  </div>
                  <div className="spark-row">
                    <span>48 H PROFILE</span>
                    <MiniSpark
                      values={
                        region
                          ? region.profiles.map((p) =>
                              impact === "carbon"
                                ? p.co2e_g_per_kwh
                                : p.water_l_per_kwh,
                            )
                          : [0, 1]
                      }
                      color={impact === "carbon" ? "#42d9a1" : "#609dff"}
                    />
                  </div>
                  <div className="region-specs">
                    <div>
                      <span>CPU CAPACITY</span>
                      <strong>
                        {region?.cpu_cores} <small>cores</small>
                      </strong>
                    </div>
                    <div>
                      <span>GPU CAPACITY</span>
                      <strong>
                        {region?.gpu_units} <small>units</small>
                      </strong>
                    </div>
                    <div>
                      <span>MEMORY</span>
                      <strong>
                        {region?.memory_gib} <small>GiB</small>
                      </strong>
                    </div>
                    <div>
                      <span>FACILITY PUE</span>
                      <strong>{region?.pue.toFixed(2)}</strong>
                    </div>
                  </div>
                  <div className="region-note">
                    <span>i</span>Infrastructure is simulated. Capacities and
                    PUE are scenario assumptions.
                  </div>
                </article>
              </section>
              <section className="lower-grid">
                <article className="panel profile-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">
                        TIME SERIES · 48 HOURS
                      </div>
                      <h2>
                        {impact === "carbon"
                          ? "Electricity impact profiles"
                          : "Water consumption profiles"}
                      </h2>
                    </div>
                    <div className="legend">
                      {dataset.regions.map((r, i) => (
                        <button
                          key={r.id}
                          onClick={() => setSelectedRegion(r.id)}
                          className={selectedRegion === r.id ? "selected" : ""}
                        >
                          <i
                            style={{
                              background: [
                                "#42d9a1",
                                "#609dff",
                                "#f4be62",
                                "#a393ff",
                              ][i % 4],
                            }}
                          />
                          {r.id}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ProfileChart regions={dataset.regions} impact={impact} />
                  <div className="chart-foot">
                    <span>
                      Each line is a deterministic scenario profile. Hour index
                      is relative to the scenario start.
                    </span>
                    <span>
                      {impact === "carbon" ? "g CO₂e / kWh" : "L / kWh"}
                    </span>
                  </div>
                </article>
                <article className="panel run-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">LATEST ENGINE OUTPUT</div>
                      <h2>Schedule comparison</h2>
                    </div>
                    <span className="run-state">
                      {busy ? (
                        <>
                          <i className="spinner" /> RUNNING
                        </>
                      ) : optimized ? (
                        "COMPUTED"
                      ) : (
                        "READY"
                      )}
                    </span>
                  </div>
                  <div className="comparison">
                    <div className="compare-head">
                      <span>POLICY</span>
                      <span>CO₂e</span>
                      <span>WATER</span>
                      <span>DELAY</span>
                    </div>
                    {[
                      {
                        title: "First-come, first-served",
                        result: baseline,
                        color: "#8293a7",
                      },
                      {
                        title:
                          optimized?.policy === "ortools_cp_sat"
                            ? "OR-Tools CP-SAT"
                            : strategyNames[strategy],
                        result: optimized,
                        color: "#42d9a1",
                      },
                    ].map((x) => (
                      <div className="compare-row" key={x.title}>
                        <span>
                          <i style={{ background: x.color }} />
                          {x.title}
                        </span>
                        <strong>
                          {x.result
                            ? `${fmt(x.result.metrics.co2e_kg)} kg`
                            : "—"}
                        </strong>
                        <strong>
                          {x.result
                            ? `${fmt(x.result.metrics.water_l, 1)} L`
                            : "—"}
                        </strong>
                        <strong>
                          {x.result
                            ? `${fmt(x.result.metrics.mean_delay_hours, 1)} h`
                            : "—"}
                        </strong>
                      </div>
                    ))}
                  </div>
                  <div className="run-summary">
                    <div>
                      <span>VALIDATION</span>
                      <strong
                        className={
                          optimized?.capacity_valid ? "good-text" : "muted-text"
                        }
                      >
                        {optimized
                          ? optimized.capacity_valid
                            ? "CAPACITY FEASIBLE"
                            : "CHECK REQUIRED"
                          : "AWAITING RUN"}
                      </strong>
                    </div>
                    <div>
                      <span>RUN ARTIFACTS</span>
                      <strong>{runs.length} SAVED LOCALLY</strong>
                    </div>
                  </div>
                  <button
                    className="text-action"
                    onClick={() => setView("schedule")}
                  >
                    Inspect schedule <span>→</span>
                  </button>
                </article>
              </section>
              <section className="panel timeline-panel">
                <div className="panel-head">
                  <div>
                    <div className="section-kicker">EXECUTION TIMELINE</div>
                    <h2>Workload placement</h2>
                  </div>
                  <button
                    className="text-action"
                    onClick={() => setView("schedule")}
                  >
                    Open observatory <span>→</span>
                  </button>
                </div>
                {optimized ? (
                  <div className="timeline">
                    <div className="timeline-scale">
                      <span>WORKLOAD</span>
                      <div>
                        {[0, 8, 16, 24, 32, 40, 48].map((h) => (
                          <span key={h}>{hourLabel(h)}</span>
                        ))}
                      </div>
                      <span>PLACEMENT</span>
                    </div>
                    {optimized.assignments.slice(0, 7).map((a) => (
                      <div className="timeline-row" key={a.workload_id}>
                        <span className="job-label">
                          <b>{a.workload_id}</b>
                          {a.workload_name}
                        </span>
                        <div className="track">
                          <div
                            className="job-bar"
                            style={{
                              left: `${(a.start_hour / 48) * 100}%`,
                              width: `${Math.max(2, (a.finish_hour / 48) * 100 - (a.start_hour / 48) * 100)}%`,
                            }}
                            title={`${a.workload_name}: ${a.region_name}, ${hourLabel(a.start_hour)}–${hourLabel(a.finish_hour)}`}
                          >
                            <span>{a.region_id}</span>
                          </div>
                        </div>
                        <span className="placement-label">
                          {a.region_id} · {hourLabel(a.start_hour)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-inline">
                    Run the comparison to populate the schedule with engine
                    output.
                  </div>
                )}
              </section>
              {view === "grid" && (
                <section className="panel data-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">PROFILE EXPLORER</div>
                      <h2>Regional values at each hour</h2>
                    </div>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>HOUR</th>
                          {dataset.regions.map((r) => (
                            <th key={r.id}>{r.id}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: 48 }, (_, h) => (
                          <tr key={h}>
                            <td>{hourLabel(h)}</td>
                            {dataset.regions.map((r) => (
                              <td key={r.id}>
                                {impact === "carbon"
                                  ? `${fmt(r.profiles[h].co2e_g_per_kwh, 0)} g`
                                  : `${fmt(r.profiles[h].water_l_per_kwh, 2)} L`}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              {view === "schedule" && (
                <section className="panel data-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">ASSIGNMENT DETAIL</div>
                      <h2>Explainable placements</h2>
                    </div>
                    <button
                      className="button subtle"
                      onClick={doExport}
                      disabled={!optimized}
                    >
                      ↓ Export CSV
                    </button>
                  </div>
                  {optimized ? (
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>WORKLOAD</th>
                            <th>REGION</th>
                            <th>EXECUTION</th>
                            <th>DELAY</th>
                            <th>ENERGY</th>
                            <th>CO₂e</th>
                            <th>PLACEMENT REASON</th>
                          </tr>
                        </thead>
                        <tbody>
                          {optimized.assignments.map((a) => (
                            <tr key={a.workload_id}>
                              <td>
                                <b>{a.workload_id}</b>
                                <br />
                                {a.workload_name}
                              </td>
                              <td>{a.region_id}</td>
                              <td>
                                {hourLabel(a.start_hour)}–
                                {hourLabel(a.finish_hour)}
                              </td>
                              <td>{a.delay_hours} h</td>
                              <td>{fmt(a.energy_kwh)} kWh</td>
                              <td>{fmt(a.co2e_g)} g</td>
                              <td>{a.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="empty-inline">
                      Run a comparison to see placements.
                    </div>
                  )}
                </section>
              )}
              {view === "optimization" && (
                <section className="panel data-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">OBJECTIVE CONTROL</div>
                      <h2>Compare scheduling methods</h2>
                    </div>
                    <span className="env-pill">RUST + CP-SAT</span>
                  </div>
                  <p className="body-copy">
                    The Rust engine provides a deterministic greedy policy that
                    enumerates feasible region and start-hour pairs in stable
                    job order. The independent Python optimizer builds a binary
                    time-indexed model and solves its global objective with
                    OR-Tools CP-SAT, including CPU, GPU, memory, release,
                    deadline, and regional capacity constraints.
                  </p>
                  <div className="formula">
                    minimize Σ (regional impact × facility energy + delay
                    penalty) + unscheduled-job penalty
                  </div>
                  <div className="settings-row">
                    <label>
                      SCHEDULING STRATEGY
                      <select
                        value={strategy}
                        onChange={(e) =>
                          setStrategy(e.target.value as Strategy)
                        }
                      >
                        {Object.entries(strategyNames).map(([id, name]) => (
                          <option value={id} key={id}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      OPTIMIZATION INDICATOR
                      <select
                        value={impact}
                        onChange={(e) =>
                          setImpact(e.target.value as "carbon" | "water")
                        }
                      >
                        <option value="carbon">
                          Climate impact (g CO₂e / kWh)
                        </option>
                        <option value="water">
                          Water consumption (L / kWh)
                        </option>
                      </select>
                    </label>
                    <button
                      className="button subtle"
                      onClick={runComparison}
                      disabled={busy}
                    >
                      {busy ? "Running…" : "Compare with baseline"}
                    </button>
                    <button
                      className="button primary"
                      onClick={runOptimization}
                      disabled={busy}
                    >
                      {busy ? "Solving…" : "Solve with CP-SAT"}
                    </button>
                  </div>
                  {optimized?.policy === "ortools_cp_sat" && (
                    <div className="provenance-card">
                      <b>CP-SAT RESULT</b>
                      <span>
                        {String(
                          (
                            optimized as Result & {
                              solver?: { status: string; runtime_ms: number };
                            }
                          ).solver?.status ?? "FEASIBLE",
                        )}
                      </span>
                      <span>Saved run · {runs[0]?.id}</span>
                    </div>
                  )}
                </section>
              )}
              {view === "experiments" && (
                <section className="panel data-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">PERSISTED RUNS</div>
                      <h2>Local experiment artifacts</h2>
                    </div>
                    <button
                      className="button primary"
                      onClick={runComparison}
                      disabled={busy}
                    >
                      ＋ New comparison
                    </button>
                  </div>
                  {runs.length ? (
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>RUN</th>
                            <th>CREATED</th>
                            <th>POLICY</th>
                            <th>IMPACT</th>
                            <th>JOBS</th>
                            <th>CO₂e</th>
                            <th>WATER</th>
                          </tr>
                        </thead>
                        <tbody>
                          {runs.map((r) => (
                            <tr key={r.id}>
                              <td>
                                <code>{r.id}</code>
                              </td>
                              <td>{new Date(r.created_at).toLocaleString()}</td>
                              <td>{r.result.policy}</td>
                              <td>{r.result.impact}</td>
                              <td>
                                {r.result.metrics.scheduled}/
                                {r.result.metrics.scheduled +
                                  r.result.metrics.unscheduled}
                              </td>
                              <td>{fmt(r.result.metrics.co2e_kg)} kg</td>
                              <td>{fmt(r.result.metrics.water_l, 1)} L</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="empty-inline">
                      Saved artifacts appear here after the first completed run.
                    </div>
                  )}
                  <p className="body-copy small-copy">
                    Run outputs are saved as JSON under{" "}
                    <code>data/processed/runs/</code>. Each record includes
                    assignments, metrics, selected impact objective, feasibility
                    status, and input provenance.
                  </p>
                </section>
              )}
              {view === "methodology" && (
                <section className="panel data-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">MODEL NOTES</div>
                      <h2>Methods &amp; limitations</h2>
                    </div>
                    <span className="provenance-tag">READ BEFORE CITING</span>
                  </div>
                  <div className="method-grid">
                    <div>
                      <h3>Scenario provenance</h3>
                      <p>{dataset.provenance}</p>
                      <h3>Environmental accounting</h3>
                      <p>
                        Facility electricity is estimated per workload-hour and
                        multiplied by each region’s PUE. CO₂e and water results
                        sum scenario profile intensity × facility energy across
                        assigned hours. No embodied impacts, network-transfer
                        energy, marginal emissions, or uncertainty intervals are
                        modeled.
                      </p>
                    </div>
                    <div>
                      <h3>Scheduling policy</h3>
                      <p>
                        Rust provides FCFS, earliest-deadline, priority,
                        load-balanced, carbon-temporal, carbon-spatial, and
                        hybrid policies. They use deterministic, non-preemptive
                        heuristics and an independent capacity validator. The
                        CP-SAT result is a separate global optimization model
                        with a bounded solve time.
                      </p>
                      <h3>Scope of evidence</h3>
                      <p>
                        Every chart and metric on this screen comes from the
                        checked-in synthetic scenario and the Rust simulation
                        outputs. Results describe this scenario only. They are
                        not measurements, forecasts, or generalizable savings
                        claims.
                      </p>
                    </div>
                  </div>
                  <div className="provenance-card">
                    <b>MODEL UNITS</b>
                    <span>Energy · kWh</span>
                    <span>Climate · g CO₂e / kWh</span>
                    <span>Water · L / kWh</span>
                    <span>Time · relative hours from scenario start</span>
                    <span>Facility model · PUE multiplier</span>
                  </div>
                </section>
              )}
            </>
          )}
          <footer className="footer">
            <span>
              CARBONSHIFT <i /> COMPUTING IN SYNC WITH THE GRID
            </span>
            <span>SCENARIO DATA IS SYNTHETIC · RESULTS ARE MODELLED</span>
          </footer>
        </div>
      </main>
      {commandOpen && (
        <div className="modal-backdrop" onClick={() => setCommandOpen(false)}>
          <div className="command-modal" onClick={(e) => e.stopPropagation()}>
            <div className="command-search">
              <Glyph name="⌕" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages and actions…"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const match = nav.find((n) =>
                      n.label.toLowerCase().includes(query.toLowerCase()),
                    );
                    if (match) {
                      setView(match.id);
                      setCommandOpen(false);
                    }
                  }
                }}
              />
              <kbd>ESC</kbd>
            </div>
            <div className="command-heading">NAVIGATION</div>
            {nav
              .filter((n) =>
                n.label.toLowerCase().includes(query.toLowerCase()),
              )
              .map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    setView(n.id);
                    setCommandOpen(false);
                  }}
                >
                  <Glyph name={n.icon} />
                  {n.label}
                  <span>↵</span>
                </button>
              ))}
            <div className="command-heading">ACTIONS</div>
            <button
              onClick={() => {
                setCommandOpen(false);
                void runComparison();
              }}
            >
              <Glyph name="▶" />
              Run paired comparison<span>↵</span>
            </button>
            <button
              onClick={() => {
                setCommandOpen(false);
                doExport();
              }}
              disabled={!optimized}
            >
              <Glyph name="↓" />
              Export latest schedule<span>↵</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
