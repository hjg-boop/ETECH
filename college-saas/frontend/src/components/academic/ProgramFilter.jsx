import React from 'react';
import LocalizedText from '../ui/LocalizedText';
export default function ProgramFilter() {
  const url = new URL(window.location.href);
  return <label className="program-filter"><LocalizedText>Program</LocalizedText>
    <select value={url.searchParams.get('programType') || ''} onChange={e => {
      if (e.target.value) url.searchParams.set('programType', e.target.value);
      else url.searchParams.delete('programType');
      window.location.assign(url.pathname + url.search);
    }}><option value=""><LocalizedText>All programs</LocalizedText></option>{['Diploma','BTech','MTech','MBA','Degree','Other'].map(p => <option key={p}>{p}</option>)}</select>
  </label>;
}
