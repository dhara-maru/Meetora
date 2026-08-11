import './ProjectsPanel.css';

function formatRelativeDate(dateStr) {
  const date = new Date(dateStr);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Today';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ProjectsPanel({ open, projects, onClose, onOpenProject, onDeleteProject, onNewProject }) {
  return (
    <div className={`projects-panel ${open ? 'open' : ''}`}>
      <div className="projects-panel-inner">
        <div className="projects-panel-header">
          <span>Projects</span>
          <div className="projects-panel-actions">
            <button className="projects-new-btn" onClick={onNewProject}>+ New</button>
            <div className="icon-btn" onClick={onClose}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>
        <div className="projects-panel-body">
          {projects.length === 0 && (
            <div className="projects-empty">No projects yet. Create one to keep files, instructions, and builds together.</div>
          )}
          {projects.map((p) => (
            <div key={p._id} className="project-item">
              <div className="project-item-main" onClick={() => onOpenProject(p._id)}>
                <div className="project-item-name">{p.name}</div>
                <div className="project-item-meta">
                  {p.chats.length} chat{p.chats.length !== 1 ? 's' : ''}
                  {p.files.length > 0 && ` · ${p.files.length} file${p.files.length !== 1 ? 's' : ''}`}
                  {' · '}{formatRelativeDate(p.updatedAt)}
                </div>
              </div>
              <button
                className="project-item-delete"
                onClick={() => onDeleteProject(p._id)}
                title="Delete project"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                  <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0l-1 14a2 2 0 01-2 2H7a2 2 0 01-2-2L4 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ProjectsPanel;
