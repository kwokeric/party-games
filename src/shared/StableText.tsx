/**
 * Text that changes with a setting without shifting the layout: it always
 * takes up the room its longest option needs. Styled by shared/lobby.css.
 */
export function StableText<K extends string>({ options, current, className }: { options: Record<K, string>; current: K; className?: string }) {
  return (
    <div className={"lobby-stable-text" + (className ? ` ${className}` : "")}>
      {(Object.keys(options) as K[]).map((key) => (
        <span key={key} className={key === current ? "is-current" : undefined} aria-hidden={key !== current}>
          {options[key]}
        </span>
      ))}
    </div>
  );
}
