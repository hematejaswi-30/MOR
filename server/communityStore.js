import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from '../shared/kolkataTransitData.js';
import { getStopById } from '../shared/router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_PATH = path.join(__dirname, 'data', 'communityReports.json');

const SEED_REPORTS = [
  {
    id: 'rep-seed-215a-fare',
    type: 'fare',
    routeId: 'r-215a',
    routeNumber: '215A',
    fromStopId: 'ultadanga',
    toStopId: 'howrah',
    reportedFareInr: 15,
    hintText: 'Conductors charge ₹15 from Hudco More to Howrah Station (₹10 minimum up to Khanna/Sealdah).',
    confirmations: 14,
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now() - 3600000
  },
  {
    id: 'rep-seed-kb16-hint',
    type: 'boarding',
    routeId: 'r-kb16',
    routeNumber: 'KB-16',
    fromStopId: 'sector_v',
    toStopId: 'gariahat',
    reportedFareInr: null,
    hintText: 'উইপ্রো মোড় সিগন্যালের ঠিক পরে ডানদিকে দাঁড়ান, সন্ধ্যায় বাস দ্রুত ভরে যায়।',
    confirmations: 9,
    createdAt: Date.now() - 72000000,
    updatedAt: Date.now() - 7200000
  },
  {
    id: 'rep-seed-45-fare',
    type: 'fare',
    routeId: 'r-45',
    routeNumber: '45',
    fromStopId: 'airport',
    toStopId: 'gariahat',
    reportedFareInr: 20,
    hintText: 'Airport Gate 1 থেকে গড়িয়াহাট ২০ টাকা প্রচলিত ভাড়া।',
    confirmations: 6,
    createdAt: Date.now() - 54000000,
    updatedAt: Date.now() - 10800000
  }
];

function ensureStore() {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(SEED_REPORTS, null, 2), 'utf8');
  }
}

export function listCommunityReports() {
  ensureStore();
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...SEED_REPORTS];
    return parsed.sort((a, b) => (b.confirmations || 0) - (a.confirmations || 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [...SEED_REPORTS];
  }
}

function saveReports(reports) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(reports, null, 2), 'utf8');
}

export function addCommunityReport({
  type,
  routeId,
  fromStopId,
  toStopId,
  reportedFareInr,
  hintText
}) {
  const route = ROUTES.find((r) => r.id === routeId);
  if (!route) return { error: 'Unknown routeId.' };

  const cleanType = type === 'boarding' ? 'boarding' : 'fare';
  const cleanHint = String(hintText || '').trim().slice(0, 240);
  const fareNum =
    reportedFareInr !== undefined && reportedFareInr !== null && reportedFareInr !== ''
      ? Number(reportedFareInr)
      : null;

  if (cleanType === 'fare' && (!Number.isFinite(fareNum) || fareNum < 5 || fareNum > 200)) {
    return { error: 'Reported fare must be between ₹5 and ₹200.' };
  }
  if (cleanType === 'boarding' && cleanHint.length < 4) {
    return { error: 'Please enter a short boarding hint (at least 4 characters).' };
  }

  const fromStop = fromStopId ? getStopById(fromStopId) : null;
  const toStop = toStopId ? getStopById(toStopId) : null;
  const now = Date.now();

  const report = {
    id: `rep-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type: cleanType,
    routeId: route.id,
    routeNumber: route.number,
    fromStopId: fromStop?.id || null,
    toStopId: toStop?.id || null,
    reportedFareInr: cleanType === 'fare' ? Math.round(fareNum) : null,
    hintText: cleanHint,
    confirmations: 1,
    createdAt: now,
    updatedAt: now
  };

  const reports = listCommunityReports();
  reports.unshift(report);
  saveReports(reports.slice(0, 120));
  return { report, reports: listCommunityReports() };
}

export function confirmCommunityReport(reportId) {
  const reports = listCommunityReports();
  const target = reports.find((r) => r.id === reportId);
  if (!target) return { error: 'Report not found.' };

  target.confirmations = (target.confirmations || 1) + 1;
  target.updatedAt = Date.now();
  saveReports(reports);
  return { report: target, reports: listCommunityReports() };
}
