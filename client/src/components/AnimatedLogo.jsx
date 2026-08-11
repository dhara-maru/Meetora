import './AnimatedLogo.css';

function AnimatedLogo({ logoSrc, size = 64 }) {
  return (
    <div className="animated-logo" style={{ width: size, height: size }}>
      <div className="animated-logo-glow" />
      <div className="animated-logo-ring animated-logo-ring-outer" />
      <div className="animated-logo-ring animated-logo-ring-inner" />
      <div className="animated-logo-orbit">
        <span className="animated-logo-dot" />
      </div>
      <img src={logoSrc} alt="" className="animated-logo-mark" />
    </div>
  );
}

export default AnimatedLogo;
