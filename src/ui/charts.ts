

export interface ChartSegment {
  label: string;
  value: number;
  color: string;
}

export const CHART_COLORS = {
  emerald: "#8fdf52",
  amber: "#e9b949",
  red: "#ef6b64",
  gray: "#7e887b",
  blue: "#70b7ff",
  purple: "#b6a2ff",
  orange: "#ef8d55",
  cyan: "#5bc9bd",
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

let chartSeq = 0;


function toB64(json: string): string {
  return Buffer.from(json, "utf8").toString("base64");
}


export function apexCard(title: string, options: Record<string, unknown>, height = 260): string {
  const id = `kg-apex-${++chartSeq}-${Date.now().toString(36)}`;
  const json = JSON.stringify(options);
  const b64 = toB64(json);
  return `<div class="kg-apex-card bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 sm:p-5 min-w-0 max-w-full overflow-hidden">
    ${title ? `<h3 class="text-sm font-semibold mb-2 text-gray-900 dark:text-gray-100 truncate">${esc(title)}</h3>` : ""}
    <div id="${id}" class="kg-apex w-full max-w-full min-w-0" style="height:${height}px;width:100%;"
         data-apex-b64="${b64}"
         data-init="typeof window.kgApex==='function'&&window.kgApex(el)"></div>
  </div>`;
}

export function apexDonut(title: string, segments: ChartSegment[]): string {
  const series = segments.map((s) => Number(s.value) || 0);
  const labels = segments.map((s) => s.label);
  const colors = segments.map((s) => s.color);
  return apexCard(title, {
    chart: {
      type: "donut",
      height: 260,
      width: "100%",
      toolbar: { show: false },
      animations: { enabled: true, speed: 350 },
      fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif",
    },
    series: series.every((v) => v === 0) ? [1] : series,
    labels: series.every((v) => v === 0) ? ["No data"] : labels,
    colors: series.every((v) => v === 0) ? ["#4b5563"] : colors,
    legend: {
      show: true,
      position: "bottom",
      fontSize: "11px",
      horizontalAlign: "center",
      itemMargin: { horizontal: 8, vertical: 2 },
    },
    dataLabels: {
      enabled: !series.every((v) => v === 0),
      dropShadow: { enabled: false },
      style: { fontSize: "10px", fontWeight: 600 },
    },
    plotOptions: {
      pie: {
        expandOnClick: false,
        donut: {
          size: "65%",
          labels: {
            show: true,
            name: { show: true, fontSize: "11px" },
            value: { show: true, fontSize: "16px", fontWeight: 700 },
            total: {
              show: true,
              label: "Total",
              fontSize: "11px",
              fontWeight: 600,
            },
          },
        },
      },
    },
    stroke: { width: 0 },
  });
}

export function apexBar(title: string, segments: ChartSegment[], horizontal = false): string {
  const data = segments.map((s) => Number(s.value) || 0);
  const cats = segments.map((s) => s.label);
  const colors = segments.map((s) => s.color);
  return apexCard(title, {
    chart: {
      type: "bar",
      height: 260,
      width: "100%",
      toolbar: { show: false },
      animations: { enabled: true, speed: 350 },
      fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif",
    },
    series: [{ name: title, data }],
    xaxis: {
      categories: cats,
      labels: {
        style: { fontSize: "10px" },
        trim: true,
        hideOverlappingLabels: true,
        rotate: 0,
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      labels: { style: { fontSize: "10px" } },
    },
    colors,
    plotOptions: {
      bar: {
        horizontal,
        borderRadius: 2,
        distributed: true,
        columnWidth: "50%",
      },
    },
    legend: { show: false },
    dataLabels: {
      enabled: true,
      offsetY: -12,
      style: { fontSize: "10px", fontWeight: 600, colors: ["#9ca3af"] },
    },
    grid: {
      strokeDashArray: 3,
      padding: { top: 12, right: 8, bottom: 0, left: 4 },
    },
    noData: { text: "No data", align: "center" },
  });
}

export function apexArea(
  title: string,
  categories: string[],
  values: number[],
  color = CHART_COLORS.blue
): string {
  return apexCard(title, {
    chart: {
      type: "area",
      height: 260,
      width: "100%",
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: { enabled: true, speed: 350 },
      fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif",
    },
    series: [{ name: title, data: values.map((v) => Number(v) || 0) }],
    xaxis: {
      categories,
      labels: {
        style: { fontSize: "10px" },
        rotate: -25,
        hideOverlappingLabels: true,
        trim: true,
        maxHeight: 48,
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      tickAmount: 4,
      labels: { style: { fontSize: "10px" } },
    },
    colors: [color],
    fill: { type: "solid", opacity: 0.12 },
    stroke: { curve: "smooth", width: 2 },
    dataLabels: { enabled: false },
    grid: {
      strokeDashArray: 3,
      padding: { top: 4, right: 8, bottom: 0, left: 4 },
    },
    noData: { text: "No data", align: "center" },
  });
}


export function monthlyBuckets(
  createdIsos: string[],
  months = 6
): { categories: string[]; values: number[] } {
  const now = new Date();
  const cats: string[] = [];
  const values: number[] = [];
  const keyCount = new Map<string, number>();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    cats.push(label);
    keyCount.set(key, 0);
    values.push(0);
  }
  const keys = [...keyCount.keys()];
  for (const iso of createdIsos) {
    if (!iso) continue;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const idx = keys.indexOf(key);
    if (idx >= 0) values[idx] += 1;
  }
  return { categories: cats, values };
}
