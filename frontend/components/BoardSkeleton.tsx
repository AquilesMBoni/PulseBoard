/** Esqueleto do quadro enquanto carrega (o leitor de tela recebe "Carregando quadro"). */
export function BoardSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Carregando quadro…</span>
      <div className="sk-board" aria-hidden="true">
        {[3, 2, 3].map((n, i) => (
          <div key={i} className="sk-col">
            <div className="sk sk-title" />
            {Array.from({ length: n }).map((_, j) => <div key={j} className="sk sk-card" />)}
          </div>
        ))}
      </div>
    </div>
  );
}
