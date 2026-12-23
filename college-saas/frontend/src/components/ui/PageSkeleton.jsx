import React from 'react';
import LocalizedText from './LocalizedText';
import '../../styles/page-skeleton.css';
export default function PageSkeleton() {
 return <div className="page-skeleton" role="status" aria-live="polite">
   <p><LocalizedText>Loading page…</LocalizedText></p>
   <div className="skeleton-heading" aria-hidden="true" />
   <div className="skeleton-cards" aria-hidden="true"><span/><span/><span/></div>
   <div className="skeleton-line" aria-hidden="true"/><div className="skeleton-line" aria-hidden="true"/>
 </div>;
}
