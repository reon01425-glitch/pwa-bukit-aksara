/**
 * Responsive zero-dependency SVG 2D Line Chart for Screen5 (`chartKalori` / `dataKalori`).
 * Mirrors MIT App Inventor ChartData2D behavior: green line & dots (#2E7D32), gridlines,
 * and automatic Y-axis / X-axis scaling, plus accessible data table sync.
 */

import { formatAngka } from './nutrition.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Render the 2D calorie history line chart inside `container` and update `tbody`.
 * @param {HTMLElement} container
 * @param {HTMLTableSectionElement | null} tbody
 * @param {Array<[number | string, number | string]>} rawPoints
 */
export function renderKaloriChart(container, tbody, rawPoints) {
  if (!container) return;

  const points = (Array.isArray(rawPoints) ? rawPoints : [])
    .map((pt) => [Number(pt?.[0]), Number(pt?.[1])])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));

  if (tbody) {
    tbody.replaceChildren();
    for (const [x, y] of points) {
      const tr = document.createElement('tr');
      const tdX = document.createElement('td');
      tdX.textContent = String(x);
      const tdY = document.createElement('td');
      tdY.textContent = formatAngka(y);
      tr.append(tdX, tdY);
      tbody.appendChild(tr);
    }
  }

  container.replaceChildren();

  if (points.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'Belum ada data di grafik. Masukkan hari & kalori di bawah lalu tekan Tambah Data.';
    container.appendChild(empty);
    return;
  }

  const width = 420;
  const height = 228;
  const padLeft = 48;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);

  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  if (minX === maxX) {
    minX = Math.max(0, minX - 1);
    maxX = maxX + 1;
  }

  let minY = 0;
  let maxY = Math.max(600, ...ys);
  // Round maxY up to a clean 100-kcal step
  maxY = Math.ceil(maxY / 100) * 100;
  if (maxY <= minY) maxY = 600;

  const scaleX = (x) => padLeft + ((x - minX) / (maxX - minX)) * plotW;
  const scaleY = (y) => padTop + plotH - ((y - minY) / (maxY - minY)) * plotH;

  const svg = createSvgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    'aria-hidden': 'true',
  });

  // Horizontal gridlines & Y-axis labels (5 steps)
  const ySteps = 4;
  for (let i = 0; i <= ySteps; i += 1) {
    const val = Math.round(minY + ((maxY - minY) / ySteps) * i);
    const yPos = scaleY(val);
    svg.appendChild(
      createSvgEl('line', {
        x1: padLeft,
        y1: yPos,
        x2: width - padRight,
        y2: yPos,
        stroke: '#E8D8C6',
        'stroke-width': 1,
      })
    );
    const label = createSvgEl('text', {
      x: padLeft - 8,
      y: yPos + 4,
      'text-anchor': 'end',
      fill: '#6E5442',
      'font-size': 11,
      'font-weight': 600,
    });
    label.textContent = formatAngka(val);
    svg.appendChild(label);
  }

  // Vertical gridlines & X-axis labels
  const uniqueXs = Array.from(new Set(xs)).sort((a, b) => a - b);
  const xTickStep = uniqueXs.length > 7 ? Math.ceil(uniqueXs.length / 6) : 1;
  uniqueXs.forEach((xVal, idx) => {
    const xPos = scaleX(xVal);
    svg.appendChild(
      createSvgEl('line', {
        x1: xPos,
        y1: padTop,
        x2: xPos,
        y2: padTop + plotH,
        stroke: '#F2E6D9',
        'stroke-width': 1,
      })
    );
    if (idx % xTickStep === 0 || idx === uniqueXs.length - 1) {
      const label = createSvgEl('text', {
        x: xPos,
        y: height - 10,
        'text-anchor': 'middle',
        fill: '#6E5442',
        'font-size': 11,
        'font-weight': 600,
      });
      label.textContent = `H${xVal}`;
      svg.appendChild(label);
    }
  });

  // Axes borders
  svg.appendChild(
    createSvgEl('line', {
      x1: padLeft,
      y1: padTop,
      x2: padLeft,
      y2: padTop + plotH,
      stroke: '#8A6F5A',
      'stroke-width': 1.5,
    })
  );
  svg.appendChild(
    createSvgEl('line', {
      x1: padLeft,
      y1: padTop + plotH,
      x2: width - padRight,
      y2: padTop + plotH,
      stroke: '#8A6F5A',
      'stroke-width': 1.5,
    })
  );

  // Recommended reference line (500 kcal benchmark / sarapan)
  const sortedPoints = [...points].sort((a, b) => a[0] - b[0]);

  if (sortedPoints.length > 1) {
    const pathD = sortedPoints
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${scaleX(x).toFixed(1)} ${scaleY(y).toFixed(1)}`)
      .join(' ');
    svg.appendChild(
      createSvgEl('path', {
        d: pathD,
        fill: 'none',
        stroke: '#2E7D32',
        'stroke-width': 2.75,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })
    );
  }

  for (const [x, y] of sortedPoints) {
    const cx = scaleX(x);
    const cy = scaleY(y);
    svg.appendChild(
      createSvgEl('circle', {
        cx,
        cy,
        r: 4.8,
        fill: '#2E7D32',
        stroke: '#FFFFFF',
        'stroke-width': 1.5,
      })
    );

    const valLabel = createSvgEl('text', {
      x: cx,
      y: Math.max(padTop + 10, cy - 9),
      'text-anchor': 'middle',
      fill: '#3E2723',
      'font-size': 10.5,
      'font-weight': 700,
    });
    valLabel.textContent = formatAngka(y);
    svg.appendChild(valLabel);
  }

  container.appendChild(svg);
}
