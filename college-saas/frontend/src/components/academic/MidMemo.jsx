import React from "react";
import { SITE } from "../../config/siteConfig";
import { memoBody, memoStyles, memoTheme, printMemo } from "../../utils/memo";

// On-screen memo + print button. The markup comes from utils/memo.js (all values HTML-escaped there).
const MidMemo = ({ memo }) => (
  <div>
    <style>{memoStyles(memoTheme())}</style>
    <div dangerouslySetInnerHTML={{ __html: memoBody(memo, SITE.collegeName) }} />
    <div style={{ textAlign: "center", marginTop: 14 }}>
      <button className="btn btn-primary" onClick={() => printMemo(memo, SITE.collegeName)}>Print / Save as PDF</button>
    </div>
  </div>
);

export default MidMemo;
