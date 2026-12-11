import { useEffect, useMemo, useState } from 'react';
import {
  PERSONALITY_LEAGUES,
  type EngineConfig,
  type OfficialPersonalityMeta,
  type PersonalityDuelRecord,
  type PersonalityLeague,
  type TemperamentTag,
} from '@rcg/shared';
import { api } from '../../services/apiClient';
import { Icon } from '../ui/Icon';
import { TEMPERAMENT_OPTIONS, dialectLabel } from './PersonalityBadges';
import { PersonalityCard } from './PersonalityCard';
import { PersonalityInspector } from './PersonalityInspector';
import { PersonalityStudio } from './PersonalityStudio';
import styles from './PersonalityGalleryView.module.css';

interface Props {
  engines: EngineConfig[];
  duels: Record<string, PersonalityDuelRecord>;
  onChallengeOfficial: (engineId: string, meta: OfficialPersonalityMeta, playerColor: 'w' | 'b' | 'r') => void;
  onUseCustom: (engineId: string, fileName: string, side: 'white' | 'black') => void;
}

export function PersonalityGalleryView({ engines, duels, onChallengeOfficial, onUseCustom }: Props) {
  const [section, setSection] = useState<'gallery' | 'studio'>('gallery');
  const [catalog, setCatalog] = useState<OfficialPersonalityMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [dialectFilter, setDialectFilter] = useState<'all' | 'rodent4' | 'rodent5' | 'lc0'>('all');
  const [collectionFilter, setCollectionFilter] = useState<'all' | 'beginner' | 'grandmaster' | 'celebrity' | 'fantasy' | 'extreme' | 'maia' | 'cercle'>('all');
  const [leagueFilter, setLeagueFilter] = useState<'all' | PersonalityLeague>('all');
  const [temperamentFilter, setTemperamentFilter] = useState<'all' | TemperamentTag>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unbeaten' | 'beaten'>('all');
  const [query, setQuery] = useState('');

  const [studioTarget, setStudioTarget] = useState<{ engineId: string; fileName: string } | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.listOfficialPersonalities()
      .then((list) => {
        if (cancelled) return;
        setCatalog(list);
        setSelectedId((cur) => (cur && list.some((p) => p.id === cur) ? cur : list[0]?.id ?? null));
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Impossible de charger les personnalités');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [engines]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((p) => {
      const col = p.collection ?? 'cercle';
      if (collectionFilter !== 'all' && col !== collectionFilter) return false;
      if (dialectFilter !== 'all' && p.dialect !== dialectFilter) return false;
      if (leagueFilter !== 'all' && p.league !== leagueFilter) return false;
      if (temperamentFilter !== 'all' && p.temperamentTag !== temperamentFilter) return false;
      const beaten = Boolean(duels[p.id]?.wins);
      if (statusFilter === 'beaten' && !beaten) return false;
      if (statusFilter === 'unbeaten' && beaten) return false;
      if (q) {
        const hay = `${p.name} ${p.epithet} ${p.originLabel} ${p.temperament} ${p.bio} ${p.favoriteOpenings.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, collectionFilter, dialectFilter, leagueFilter, temperamentFilter, statusFilter, query, duels]);

  const activeMeta = useMemo(
    () => filtered.find((p) => p.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const r4Count = useMemo(() => catalog.filter((p) => p.dialect === 'rodent4').length, [catalog]);
  const r5Count = useMemo(() => catalog.filter((p) => p.dialect === 'rodent5').length, [catalog]);
  const lc0Count = useMemo(() => catalog.filter((p) => p.dialect === 'lc0').length, [catalog]);
  const beginnerCount = useMemo(() => catalog.filter((p) => p.collection === 'beginner').length, [catalog]);
  const gmCount = useMemo(() => catalog.filter((p) => p.collection === 'grandmaster').length, [catalog]);
  const celebCount = useMemo(() => catalog.filter((p) => p.collection === 'celebrity').length, [catalog]);
  const fantasyCount = useMemo(() => catalog.filter((p) => p.collection === 'fantasy').length, [catalog]);
  const extremeCount = useMemo(() => catalog.filter((p) => p.collection === 'extreme').length, [catalog]);
  const maiaCount = useMemo(() => catalog.filter((p) => p.collection === 'maia').length, [catalog]);
  const cercleCount = catalog.length - beginnerCount - gmCount - celebCount - fantasyCount - extremeCount - maiaCount;

  const beatenCount = useMemo(
    () => catalog.filter((p) => (duels[p.id]?.wins ?? 0) > 0).length,
    [catalog, duels],
  );

  const engineForDialect = (dialect: 'rodent4' | 'rodent5' | 'lc0') =>
    engines.find((e) => e.dialect === dialect);

  const handleDuplicateToStudio = async (meta: OfficialPersonalityMeta) => {
    const eng = engineForDialect(meta.dialect);
    if (!eng) {
      setNotice({
        ok: false,
        text: `Ajoutez d'abord un moteur ${dialectLabel(meta.dialect)} dans « Moteurs » pour dupliquer cette fiche.`,
      });
      return;
    }
    setNotice(null);
    try {
      const [content, existing] = await Promise.all([
        api.readPersonality(eng.id, meta.fileName),
        api.listPersonalities(eng.id),
      ]);
      const base = meta.id.replace(/^(r4|r5)-\d+-/, '');
      let copyName = `${base}-perso.txt`;
      let idx = 2;
      while (existing.some((f) => f.fileName.toLowerCase() === copyName.toLowerCase())) {
        copyName = `${base}-perso-${idx++}.txt`;
      }
      await api.savePersonality(eng.id, copyName, content, 'app', false);
      setStudioTarget({ engineId: eng.id, fileName: copyName });
      setSection('studio');
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Erreur lors de la duplication' });
    }
  };

  const resetFilters = () => {
    setCollectionFilter('all');
    setDialectFilter('all');
    setLeagueFilter('all');
    setTemperamentFilter('all');
    setStatusFilter('all');
    setQuery('');
  };

  return (
    <section className={styles.stage} aria-label="Galerie et Atelier des personnalités">
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>
            {section === 'gallery' ? 'Galerie des Personnalités' : 'Atelier Sur-Mesure'}
          </h1>
          <p className={styles.subtitle}>
            {section === 'gallery'
              ? `${catalog.length} adversaires uniques (${gmCount} Grands Maîtres · ${celebCount} Célébrités · ${cercleCount} Le Cercle) · ${beatenCount}/${catalog.length} vaincus`
              : 'Créez et réglez vos personnalités UCI personnalisées ou modifiez une copie d’un joueur officiel.'}
          </p>
        </div>

        <div className={styles.headerRight}>
          <div className="seg" role="tablist" aria-label="Mode de vue Personnalités">
            <button
              type="button"
              role="tab"
              aria-selected={section === 'gallery'}
              className={section === 'gallery' ? 'on' : ''}
              onClick={() => setSection('gallery')}
            >
              <Icon name="users" size={15} />
              Galerie Officielle ({catalog.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'studio'}
              className={section === 'studio' ? 'on' : ''}
              onClick={() => setSection('studio')}
            >
              <Icon name="sliders" size={15} />
              Atelier Sur-Mesure
            </button>
          </div>
        </div>
      </header>

      {notice && (
        <div className={notice.ok ? 'note ok' : 'banner err'} role="status">
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Fermer">
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      {section === 'studio' ? (
        <PersonalityStudio
          engines={engines}
          initialFile={studioTarget}
          onUse={onUseCustom}
        />
      ) : (
        <>
          <div className={styles.filtersBar}>
            <div className={styles.filtersRow}>
              <div className="seg" role="group" aria-label="Filtrer par collection">
                {([
                  ['all', `Tous (${catalog.length})`],
                  ['beginner', `Débutants (${beginnerCount})`],
                  ['grandmaster', `Grands Maîtres (${gmCount})`],
                  ['celebrity', `Célébrités (${celebCount})`],
                  ['fantasy', `Fantasy (${fantasyCount})`],
                  ['extreme', `Extrêmes (${extremeCount})`],
                  ...(maiaCount > 0 ? [['maia', `Réseaux Lc0 (${maiaCount})`] as const] : []),
                  ['cercle', `Le Cercle (${cercleCount})`],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={collectionFilter === val ? 'on' : ''}
                    onClick={() => setCollectionFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="seg" role="group" aria-label="Filtrer par moteur">
                {([
                  ['all', 'Tous moteurs'],
                  ['rodent4', `Rodent IV (${r4Count})`],
                  ['rodent5', `Rodent V (${r5Count})`],
                  ...(lc0Count > 0 ? [['lc0', `Lc0 (${lc0Count})`] as const] : []),
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={dialectFilter === val ? 'on' : ''}
                    onClick={() => setDialectFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="row wrap">
                <select
                  aria-label="Filtrer par tempérament"
                  value={temperamentFilter}
                  onChange={(e) => setTemperamentFilter(e.target.value as 'all' | TemperamentTag)}
                >
                  <option value="all">Tous tempéraments</option>
                  {TEMPERAMENT_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>

                <select
                  aria-label="Filtrer par palmarès"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'unbeaten' | 'beaten')}
                >
                  <option value="all">Tous statuts</option>
                  <option value="unbeaten">À vaincre</option>
                  <option value="beaten">Déjà vaincus ({beatenCount})</option>
                </select>
              </div>

              <div className={styles.searchWrap}>
                <Icon name="search" size={15} className={styles.searchIcon} />
                <input
                  type="search"
                  className={styles.searchInput}
                  placeholder="Nom, ville, ouverture, style…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Rechercher une personnalité"
                />
              </div>
            </div>

            <div className={styles.filtersRow}>
              <div className={styles.leagueChips} role="group" aria-label="Filtrer par ligue">
                <button
                  type="button"
                  className={`${styles.leagueBtn} ${leagueFilter === 'all' ? 'on' : ''}`}
                  onClick={() => setLeagueFilter('all')}
                >
                  Toutes les ligues
                </button>
                {PERSONALITY_LEAGUES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className={`${styles.leagueBtn} ${leagueFilter === l.id ? 'on' : ''}`}
                    onClick={() => setLeagueFilter(l.id)}
                  >
                    {l.shortLabel} · {l.rangeLabel}
                  </button>
                ))}
              </div>
              <span className="muted small tabular">
                {filtered.length} affiché{filtered.length > 1 ? 's' : ''}
              </span>
            </div>
          </div>

          {error ? (
            <div className="banner err" role="alert">
              <span>{error}</span>
            </div>
          ) : loading ? (
            <div className={styles.skeletonGrid} aria-busy="true" aria-label="Chargement des portraits">
              {Array.from({ length: 12 }).map((_, idx) => (
                <div key={idx} className={styles.skeletonCard} />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className={styles.emptyState}>
              <p className="muted">Aucune personnalité ne correspond à ces critères.</p>
              <button type="button" onClick={resetFilters}>Réinitialiser les filtres</button>
            </div>
          ) : (
            <div className={styles.content}>
              <div className={styles.grid}>
                {filtered.map((meta) => (
                  <PersonalityCard
                    key={meta.id}
                    meta={meta}
                    duel={duels[meta.id]}
                    selected={activeMeta?.id === meta.id}
                    onSelect={(m) => setSelectedId(m.id)}
                  />
                ))}
              </div>

              {activeMeta && (
                <aside className={styles.inspectorCard} aria-label="Détails de la personnalité">
                  <PersonalityInspector
                    meta={activeMeta}
                    duel={duels[activeMeta.id]}
                    engineAvailable={Boolean(engineForDialect(activeMeta.dialect))}
                    onChallenge={(m, side) => {
                      const eng = engineForDialect(m.dialect);
                      if (eng) onChallengeOfficial(eng.id, m, side);
                    }}
                    onDuplicateToStudio={handleDuplicateToStudio}
                  />
                </aside>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
