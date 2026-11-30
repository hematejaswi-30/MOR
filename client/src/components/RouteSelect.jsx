import React, { useEffect, useMemo, useState } from 'react';
import { ROUTES } from '@shared/kolkataTransitData.js';

export function RouteSelect({ value, onChange, lang, disabled = false }) {
  const selected = useMemo(
    () => ROUTES.find((r) => r.id === value) || ROUTES[0],
    [value]
  );

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (selected && !open) {
      setQuery(`${selected.number} — ${lang === 'bn' ? selected.nameBn : selected.nameEn}`);
    }
  }, [selected, lang, open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isExactSelectedLabel =
      selected &&
      q === `${selected.number} — ${lang === 'bn' ? selected.nameBn : selected.nameEn}`.toLowerCase();
    if (!q || isExactSelectedLabel) {
      return ROUTES.slice(0, 25);
    }
    return ROUTES.filter(
      (r) =>
        r.number.toLowerCase().includes(q) ||
        r.nameEn.toLowerCase().includes(q) ||
        r.nameBn.toLowerCase().includes(q)
    ).slice(0, 25);
  }, [query, selected, lang]);

  return (
    <div className="input-box" style={{ minWidth: 230 }}>
      <input
        className="text-input"
        disabled={disabled}
        value={query}
        placeholder={lang === 'bn' ? 'রুট খুঁজুন (যেমন 201, 215A)...' : 'Search 1,182 routes (e.g. 201, DN-21)...'}
        onFocus={() => {
          setOpen(true);
          setQuery('');
        }}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && !disabled && matches.length > 0 && (
        <div className="autocomplete-list">
          {matches.map((r) => (
            <button
              key={r.id}
              type="button"
              className="autocomplete-item"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(r.id);
                setQuery(`${r.number} — ${lang === 'bn' ? r.nameBn : r.nameEn}`);
                setOpen(false);
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                  <span className="badge badge-bus" style={{ fontSize: '0.7rem', padding: '2px 7px', marginRight: 6 }}>
                    {r.number}
                  </span>
                  {lang === 'bn' ? r.nameBn : r.nameEn}
                </div>
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{r.operatorType}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
