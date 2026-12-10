import React, { useMemo, useState } from 'react';
import { IndianRupee, Info, CheckCircle2, MessageSquarePlus, ArrowLeftRight } from 'lucide-react';
import { ROUTES } from '@shared/kolkataTransitData.js';
import { calculateFare, getStopById } from '@shared/router.js';
import { RouteSelect } from './RouteSelect.jsx';
import { enqueuePendingReport } from '../utils/offlineQueue.js';

export function MorFareTab({
  lang,
  routeId,
  setRouteId,
  fromStopId,
  setFromStopId,
  toStopId,
  setToStopId,
  communityReports = [],
  setCommunityReports
}) {
  const [reportType, setReportType] = useState('fare');
  const [reportedFare, setReportedFare] = useState('');
  const [hintText, setHintText] = useState('');
  const [submitStatus, setSubmitStatus] = useState('');

  const route = useMemo(
    () => ROUTES.find((r) => r.id === routeId) || ROUTES[0],
    [routeId]
  );

  const validFrom = route.stopIds.includes(fromStopId) ? fromStopId : route.stopIds[0];
  const validTo =
    route.stopIds.includes(toStopId) && toStopId !== validFrom
      ? toStopId
      : route.stopIds[route.stopIds.length - 1];

  const fromIdx = route.stopIds.indexOf(validFrom);
  const toIdx = route.stopIds.indexOf(validTo);
  const hopCount = Math.max(1, Math.abs(toIdx - fromIdx));

  const fare = calculateFare(route.operatorType, hopCount);

  const routeReports = useMemo(
    () => communityReports.filter((r) => r.routeId === route.id),
    [communityReports, route.id]
  );

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setSubmitStatus('');
    try {
      const resp = await fetch('/api/community/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: reportType,
          routeId: route.id,
          fromStopId: validFrom,
          toStopId: validTo,
          reportedFareInr: reportType === 'fare' ? Number(reportedFare || fare.typicalFareInr) : null,
          hintText
        })
      });
      const data = await resp.json();
      if (!resp.ok) {
        setSubmitStatus(data?.error || 'Could not save report.');
        return;
      }
      if (Array.isArray(data?.reports)) setCommunityReports?.(data.reports);
      setHintText('');
      setReportedFare('');
      setSubmitStatus(
        lang === 'bn'
          ? 'ধন্যবাদ! আপনার তথ্যটি কমিউনিটি ডেটাসেটে যুক্ত হয়েছে।'
          : 'Thanks! Added to the crowd-verified Kolkata bus dataset.'
      );
    } catch {
      const saved = await enqueuePendingReport({
        type: reportType,
        routeId: route.id,
        fromStopId: validFrom,
        toStopId: validTo,
        reportedFareInr: reportType === 'fare' ? Number(reportedFare || fare.typicalFareInr) : null,
        hintText
      });
      setCommunityReports?.((prev) => [
        {
          id: saved.localId,
          type: saved.type,
          routeId: saved.routeId,
          routeNumber: route.number,
          fromStopId: saved.fromStopId,
          toStopId: saved.toStopId,
          reportedFareInr: saved.reportedFareInr,
          hintText: saved.hintText,
          confirmations: 1,
          pendingSync: true,
          createdAt: saved.queuedAt
        },
        ...(prev || [])
      ]);
      setHintText('');
      setReportedFare('');
      setSubmitStatus(
        lang === 'bn'
          ? 'অফলাইনে সেভ হয়েছে (IndexedDB) — নেট এলে অটো সিঙ্ক হবে।'
          : 'Saved offline in IndexedDB — will auto-sync when internet returns.'
      );
    }
  };

  const handleConfirm = async (id) => {
    try {
      const resp = await fetch(`/api/community/verify/${id}`, { method: 'POST' });
      const data = await resp.json();
      if (resp.ok && Array.isArray(data?.reports)) {
        setCommunityReports?.(data.reports);
      }
    } catch {
      // ignore offline error
    }
  };

  return (
    <div className="stack">
      <div className="card stack">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
            Mor Fare • {lang === 'bn' ? 'অফলাইন স্টেজ ভাড়া ক্যালকুলেটর' : 'Offline Stage-Wise Fare Calculator'}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#475569' }}>
            {lang === 'bn'
              ? 'সরকারি বিজ্ঞাপিত ভাড়া এবং বাস্তবে কন্ডাক্টর যে ভাড়া নেন—দুটিই স্পষ্টভাবে দেখানো হয়েছে।'
              : 'Shows both notified official stage slabs and typical ground fares charged on private & minibus routes.'}
          </p>
        </div>

        <div className="grid-2">
          <div>
            <label className="field-label">{lang === 'bn' ? 'বাস রুট বেছে নিন' : 'Select Bus Route'}</label>
            <RouteSelect
              value={route.id}
              lang={lang}
              onChange={(nextId) => {
                const next = ROUTES.find((r) => r.id === nextId);
                setRouteId(nextId);
                if (next) {
                  setFromStopId(next.stopIds[0]);
                  setToStopId(next.stopIds[next.stopIds.length - 1]);
                }
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="field-label">{lang === 'bn' ? 'ওঠার মোড়' : 'Board At'}</label>
              <select
                className="select-input"
                value={validFrom}
                onChange={(e) => setFromStopId(e.target.value)}
              >
                {route.stopIds.map((id) => {
                  const s = getStopById(id);
                  return (
                    <option key={id} value={id}>
                      {lang === 'bn' ? s?.nameBn : s?.nameEn}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="field-label">{lang === 'bn' ? 'নামার মোড়' : 'Get Off At'}</label>
              <select
                className="select-input"
                value={validTo}
                onChange={(e) => setToStopId(e.target.value)}
              >
                {route.stopIds.map((id) => {
                  const s = getStopById(id);
                  return (
                    <option key={id} value={id}>
                      {lang === 'bn' ? s?.nameBn : s?.nameEn}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="card" style={{ background: 'var(--surface-alt)', boxShadow: 'none' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--navy)', fontWeight: 700, textTransform: 'uppercase' }}>
              {lang === 'bn' ? 'বাস্তবে প্রচলিত ভাড়া' : 'Typical Ground Fare'}
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 800, margin: '6px 0', color: 'var(--navy)' }}>
              <IndianRupee size={22} style={{ verticalAlign: 'middle' }} />
              {fare.typicalFareInr}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
              {hopCount} {lang === 'bn' ? 'স্টপ' : 'stops'} • {fare.stages}{' '}
              {lang === 'bn' ? 'ভাড়ার ধাপ (Stage)' : 'fare stage(s)'} • {route.operatorType}
            </div>
          </div>

          <div className="card" style={{ background: 'var(--surface)', boxShadow: 'none' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              {lang === 'bn' ? 'সরকারি বিজ্ঞাপিত স্ল্যাব' : 'Official Notified Slab'}
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 800, margin: '6px 0', color: '#334155' }}>
              <IndianRupee size={22} style={{ verticalAlign: 'middle' }} />
              {fare.officialFareInr}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
              <Info size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {lang === 'bn' ? fare.fareGapNoteBn : fare.fareGapNoteEn}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setFromStopId(validTo);
              setToStopId(validFrom);
            }}
          >
            <ArrowLeftRight size={14} />
            {lang === 'bn' ? 'দিক উল্টে দিন' : 'Swap Stops'}
          </button>
        </div>
      </div>

      {/* Crowd-Verified Open Dataset Contribution */}
      <div className="card stack">
        <div>
          <h3 style={{ margin: 0, fontSize: '0.98rem' }}>
            <MessageSquarePlus size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {lang === 'bn'
              ? `কমিউনিটি যাচাইকৃত ভাড়া ও ওঠার টিপস (${route.number})`
              : `Crowd-Verified Fares & Boarding Hints (${route.number})`}
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#475569' }}>
            {lang === 'bn'
              ? 'কন্ডাক্টর আসল কত ভাড়া নিয়েছে বা মোড়ের কোথায় দাঁড়াতে হয় তা যোগ করুন ও যাচাই করুন।'
              : 'Verify actual conductor-charged fares or add local boarding hints to improve Kolkata’s open dataset.'}
          </p>
        </div>

        <form onSubmit={handleSubmitReport} className="stack">
          <div className="chip-row">
            <button
              type="button"
              className="btn-ghost"
              style={{
                borderColor: reportType === 'fare' ? '#0f172a' : undefined,
                background: reportType === 'fare' ? '#fef9c3' : undefined
              }}
              onClick={() => setReportType('fare')}
            >
              {lang === 'bn' ? 'ভাড়া যাচাই' : 'Report Actual Fare'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{
                borderColor: reportType === 'boarding' ? '#0f172a' : undefined,
                background: reportType === 'boarding' ? '#fef9c3' : undefined
              }}
              onClick={() => setReportType('boarding')}
            >
              {lang === 'bn' ? 'ওঠার স্থান (Hint)' : 'Add Boarding Hint'}
            </button>
          </div>

          <div className="grid-2">
            {reportType === 'fare' && (
              <div>
                <label className="field-label">
                  {lang === 'bn' ? 'আসল ভাড়া (₹)' : 'Actual Fare Paid (INR ₹)'}
                </label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  className="text-input"
                  value={reportedFare}
                  placeholder={String(fare.typicalFareInr)}
                  onChange={(e) => setReportedFare(e.target.value)}
                />
              </div>
            )}
            <div style={{ gridColumn: reportType === 'boarding' ? '1 / -1' : undefined }}>
              <label className="field-label">
                {lang === 'bn' ? 'সংক্ষিপ্ত তথ্য (বাংলা/English)' : 'Note / Where to stand'}
              </label>
              <input
                className="text-input"
                value={hintText}
                placeholder={
                  reportType === 'fare'
                    ? lang === 'bn'
                      ? 'যেমন: হুদকো থেকে হাওড়া ১৫ টাকা নিচ্ছে'
                      : 'e.g. Paid ₹15 from Hudco to Howrah'
                    : lang === 'bn'
                      ? 'যেমন: সিগন্যালের বাম দিকে দাঁড়ান'
                      : 'e.g. Stand near traffic booth before signal'
                }
                onChange={(e) => setHintText(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="submit" className="btn-primary">
              <CheckCircle2 size={15} />
              {lang === 'bn' ? 'তথ্য জমা দিন' : 'Submit Verification'}
            </button>
            {submitStatus && (
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#059669' }}>
                {submitStatus}
              </span>
            )}
          </div>
        </form>

        {routeReports.length > 0 && (
          <div className="stack">
            {routeReports.map((rep) => {
              const fromS = rep.fromStopId ? getStopById(rep.fromStopId) : null;
              const toS = rep.toStopId ? getStopById(rep.toStopId) : null;
              return (
                <div
                  key={rep.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '1px solid #e2ddd2',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ fontSize: '0.84rem' }}>
                    <div style={{ fontWeight: 700 }}>
                      {rep.type === 'fare'
                        ? `₹${rep.reportedFareInr} `
                        : lang === 'bn'
                          ? 'ওঠার টিপস • '
                          : 'Boarding Tip • '}
                      {fromS && toS
                        ? `${lang === 'bn' ? fromS.nameBn : fromS.nameEn} → ${lang === 'bn' ? toS.nameBn : toS.nameEn}`
                        : rep.routeNumber}
                    </div>
                    {rep.hintText && <div style={{ color: '#475569' }}>{rep.hintText}</div>}
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => handleConfirm(rep.id)}
                  >
                    <CheckCircle2 size={14} color="#059669" />
                    {rep.confirmations || 1} {lang === 'bn' ? 'জন নিশ্চিত' : 'Confirmed • +1'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, fontSize: '0.95rem' }}>
          {lang === 'bn' ? 'স্টেজ অনুযায়ী ভাড়ার তুলনা' : 'Stage Slab Comparison (Starter Reference)'}
        </h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2ddd2', color: '#475569' }}>
                <th style={{ padding: '8px 6px' }}>{lang === 'bn' ? 'ধাপ' : 'Stages'}</th>
                <th style={{ padding: '8px 6px' }}>Private (Official / Typical)</th>
                <th style={{ padding: '8px 6px' }}>Minibus (Official / Typical)</th>
                <th style={{ padding: '8px 6px' }}>AC Shuttle</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4].map((st) => {
                const hops = st * 2;
                const p = calculateFare('Private', hops);
                const m = calculateFare('Minibus', hops);
                const a = calculateFare('AC Shuttle', hops);
                return (
                  <tr key={st} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px 6px', fontWeight: 700 }}>Stage {st}</td>
                    <td style={{ padding: '8px 6px' }}>
                      ₹{p.officialFareInr} / <strong>₹{p.typicalFareInr}</strong>
                    </td>
                    <td style={{ padding: '8px 6px' }}>
                      ₹{m.officialFareInr} / <strong>₹{m.typicalFareInr}</strong>
                    </td>
                    <td style={{ padding: '8px 6px' }}>₹{a.typicalFareInr}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
