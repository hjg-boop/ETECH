import React from "react";

// Free OpenStreetMap embed (no API key, no extra libraries). It re-renders with a new marker on each update.
const BusMap = ({ lat, lng, height = 340 }) => {
  const d = 0.008;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d * 1.6},${lat - d},${lng + d * 1.6},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  return (
    <div>
      <iframe title="Bus location map" src={src} style={{ width: "100%", height, border: "1px solid var(--paper-line)", borderRadius: 12 }} loading="lazy" />
      <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13 }}>Open in Google Maps</a>
    </div>
  );
};

export default BusMap;
