export default function StateNotice({ variant = 'empty', title, description, action }) {
  return (
    <div
      className={`state-box${variant === 'error' ? ' error' : ''}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <h2 className="state-title">{title}</h2>
      {description && <p className="state-desc">{description}</p>}
      {action}
    </div>
  );
}
