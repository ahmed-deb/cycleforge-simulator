// CycleForge ECharts 5 gauges, rolling time-series trends, and alarm journal.

import { sim, f } from './physics.js';

let history = [];
let seenAlarms = new Set();
let journal = [];
let charts = [];
let resizeBound = false;

function getEcharts() {
  return typeof window !== 'undefined' ? window.echarts : null;
}

export function initCharts() {
  const E = getEcharts();
  if (!E || charts.length === 5) return charts.length === 5;

  const ids = ['g1', 'g2', 'g3', 't1', 't2'];
  const els = ids.map((id) => document.getElementById(id));
  if (els.some((el) => !el)) return false;

  charts = els.map((el) => E.init(el, undefined, { renderer: 'canvas' }));

  if (!resizeBound) {
    resizeBound = true;
    window.addEventListener('resize', () => {
      charts.forEach((c) => c && c.resize());
    });
  }
  return true;
}

function gaugeOption(name, value, max, unit, zones) {
  const safeVal = Number.isFinite(value) ? +value.toFixed(1) : 0;
  return {
    backgroundColor: 'transparent',
    series: [
      {
        type: 'gauge',
        startAngle: 215,
        endAngle: -35,
        min: 0,
        max,
        radius: '92%',
        center: ['50%', '54%'],
        progress: {
          show: true,
          width: 9,
          roundCap: true,
          itemStyle: { color: '#1abc9c' }
        },
        axisLine: {
          roundCap: true,
          lineStyle: {
            width: 9,
            color: zones || [[1, '#233344']]
          }
        },
        pointer: {
          show: true,
          length: '56%',
          width: 3,
          itemStyle: { color: '#e2e8f0' }
        },
        axisTick: {
          distance: -15,
          splitNumber: 5,
          lineStyle: { width: 1, color: '#475569' }
        },
        splitLine: {
          distance: -17,
          length: 7,
          lineStyle: { width: 1.5, color: '#64748b' }
        },
        axisLabel: {
          distance: 14,
          color: '#94a3b8',
          fontSize: 9,
          fontFamily: 'JetBrains Mono, monospace'
        },
        anchor: {
          show: true,
          showAbove: true,
          size: 8,
          itemStyle: { borderWidth: 2, borderColor: '#1abc9c', color: '#0a1016' }
        },
        title: {
          offsetCenter: [0, '88%'],
          color: '#94a3b8',
          fontSize: 11.5,
          fontWeight: 500,
          fontFamily: 'IBM Plex Sans, sans-serif'
        },
        detail: {
          valueAnimation: true,
          offsetCenter: [0, '60%'],
          fontSize: 16,
          fontWeight: 600,
          fontFamily: 'JetBrains Mono, monospace',
          color: '#f1f5f9',
          formatter: () => `${f(safeVal, 1)} ${unit}`
        },
        data: [{ value: safeVal, name }]
      }
    ]
  };
}

function trendOption(names, keys, yAxes, colors) {
  return {
    backgroundColor: 'transparent',
    color: colors,
    animation: false,
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#101922',
      borderColor: '#324961',
      textStyle: { color: '#f1f5f9', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
      axisPointer: { lineStyle: { color: '#475569', type: 'dashed' } }
    },
    legend: {
      top: 4,
      textStyle: { color: '#cbd5e1', fontSize: 11, fontFamily: 'IBM Plex Sans, sans-serif' },
      itemWidth: 14,
      itemHeight: 3
    },
    grid: { left: 48, right: yAxes.length > 1 ? 48 : 20, top: 34, bottom: 26 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: history.map((h) => h.t),
      axisLine: { lineStyle: { color: '#233344' } },
      axisLabel: { color: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }
    },
    yAxis: yAxes.map((ax) => ({
      ...ax,
      axisLine: { show: false },
      axisLabel: { color: '#94a3b8', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      splitLine: { lineStyle: { color: '#1b2938' } }
    })),
    series: names.map((name, i) => ({
      name,
      type: 'line',
      showSymbol: false,
      smooth: 0.15,
      lineStyle: { width: 2 },
      yAxisIndex: yAxes.length > 1 ? i : 0,
      data: history.map((h) => +h[keys[i]].toFixed(1))
    }))
  };
}

export function updateTrendsAndJournal(alarms) {
  const { R } = sim;
  const timestamp = new Date().toLocaleTimeString('en-GB');

  history.push({ t: timestamp, ...R, e: R.eff * 100 });
  if (history.length > 120) history.shift();

  // Alarm journal diff
  const nowTexts = alarms.map((a) => a.text);
  nowTexts
    .filter((msg) => !seenAlarms.has(msg))
    .forEach((msg) => journal.unshift(`${timestamp}  ${msg}`));
  [...seenAlarms]
    .filter((msg) => !nowTexts.includes(msg))
    .forEach((msg) => journal.unshift(`${timestamp}  Cleared: ${msg}`));
  seenAlarms = new Set(nowTexts);
  journal = journal.slice(0, 50);

  const jrEl = document.getElementById('jr');
  if (jrEl) {
    jrEl.textContent = journal.join('\n') || 'No alarms yet';
  }

  // Lazy-init ECharts if CDN script finished loading slightly later
  if (charts.length < 5) {
    initCharts();
  }
  if (charts.length < 5) return;

  charts[0].setOption(
    gaugeOption('Net power', Math.max(0, R.net), 500, 'MW', [
      [0.85, '#233344'],
      [1, 'rgba(39, 174, 96, 0.35)']
    ])
  );
  charts[1].setOption(
    gaugeOption('Efficiency (LHV)', R.eff * 100, 70, '%', [
      [0.5, '#233344'],
      [0.82, 'rgba(26, 188, 156, 0.35)'],
      [1, 'rgba(39, 174, 96, 0.45)']
    ])
  );
  charts[2].setOption(
    gaugeOption('Backpressure', R.p, 60, 'kPa', [
      [25 / 60, 'rgba(26, 188, 156, 0.25)'],
      [50 / 60, 'rgba(243, 156, 18, 0.42)'],
      [1, 'rgba(239, 68, 68, 0.55)']
    ])
  );

  charts[3].setOption(
    trendOption(
      ['Net MW', 'GT MW', 'ST MW'],
      ['net', 'gt', 'st'],
      [{ type: 'value', name: '' }],
      ['#1abc9c', '#f39c12', '#27ae60']
    )
  );
  charts[4].setOption(
    trendOption(
      ['Efficiency %', 'Backpressure kPa'],
      ['e', 'p'],
      [
        { type: 'value', scale: true },
        { type: 'value', scale: true }
      ],
      ['#1abc9c', '#f39c12']
    )
  );
}

export function clearTrends() {
  history = [];
  if (charts.length === 5) {
    charts[3].setOption({ xAxis: { data: [] }, series: [{ data: [] }, { data: [] }, { data: [] }] });
    charts[4].setOption({ xAxis: { data: [] }, series: [{ data: [] }, { data: [] }] });
  }
}

export function clearJournal() {
  journal = [];
  seenAlarms = new Set();
  const jrEl = document.getElementById('jr');
  if (jrEl) jrEl.textContent = 'No alarms yet';
}
