interface Props { get: (name: string, fallback: number) => number }

const clamp = (v: number) => Math.max(0, Math.min(100, v));

/** Synthèse indicative (heuristique) du style, à partir de quelques paramètres courants. */
export function profileAxes(get: Props['get']): Array<{ label: string; value: number }> {
  const att = get('OwnAttack', 100), opp = get('OppAttack', 100);
  const mob = get('OwnMobility', 100);
  const q = get('QueenValueMg', 975) / 975;
  return [
    { label: 'Agressivité', value: clamp(att / 2) },
    { label: 'Solidité', value: clamp(opp / 2) },
    { label: 'Activité', value: clamp(mob / 2) },
    { label: 'Valeur dame', value: clamp(q * 50) },
  ];
}

export function PersonalityRadarSummary({ get }: Props) {
  const axes = profileAxes(get);
  return (
    <div className="profile" aria-label="Synthèse du profil (indicative)">
      {axes.map((a) => (
        <div key={a.label} className="bar-row">
          <span className="small">{a.label}</span>
          <div className="bar"><div style={{ width: `${a.value}%` }} /></div>
        </div>
      ))}
      <p className="muted small">Aperçu indicatif, basé sur les valeurs courantes (100 % = neutre).</p>
    </div>
  );
}
