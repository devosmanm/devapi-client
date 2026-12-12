export function SectionHead({ id, title, intro }: { id: string; title: string; intro?: string }) {
  return (
    <div className="welcome-section-head" data-reveal>
      <h2 id={id}>{title}</h2>
      {intro ? <p>{intro}</p> : null}
    </div>
  );
}
