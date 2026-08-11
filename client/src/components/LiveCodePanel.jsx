import { useEffect, useRef } from 'react';
import './LiveCodePanel.css';

function LiveCodePanel({ code, phase }) {
  const bodyRef = useRef(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [code]);

  return (
    <div className="live-code-panel">
      <div className="live-code-header">
        <div className="live-code-dots">
          <span className="live-code-dot-red" />
          <span className="live-code-dot-yellow" />
          <span className="live-code-dot-green" />
        </div>
        <div className="live-code-phase">
          <span className="live-code-phase-pulse" />
          {phase}
        </div>
      </div>
      <div className="live-code-body" ref={bodyRef}>
        <pre>
          {code}
          <span className="live-code-cursor" />
        </pre>
      </div>
    </div>
  );
}

export default LiveCodePanel;
