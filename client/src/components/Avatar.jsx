import './Avatar.css';

const FALLBACK_COLORS = ['#0057ff', '#7c3aed', '#0891b2', '#c026d3', '#ea580c', '#16a34a'];

function colorForName(name) {
  const str = name || '?';
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

function Avatar({ user, size = 32 }) {
  const name = user?.displayName || user?.name || '';

  if (user?.picture) {
    return (
      <img
        className="avatar-img"
        src={user.picture}
        alt={name}
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
      />
    );
  }

  const initial = name.trim()[0]?.toUpperCase() || '?';
  return (
    <div
      className="avatar-fallback"
      style={{ width: size, height: size, fontSize: size * 0.42, background: colorForName(name) }}
    >
      {initial}
    </div>
  );
}

export default Avatar;
