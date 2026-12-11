import { useEffect, useMemo, useState } from 'react';
import {
  PERSONALITY_LEAGUES,
  type EngineConfig,
  type OfficialPersonalityMeta,
  type PersonalityDuelRecord,
  type PersonalityFileInfo,
  type PersonalityLeague,
} from '@rcg/shared';
import { api } from '../../services/apiClient';
import type { SideConfig } from '../../state/useChessApp';
import { Icon } from '../ui/Icon';
import { dialectLabel } from './PersonalityBadges';
import { PersonalityCard } from './PersonalityCard';
import styles from './PersonalityPickerModal.module.css';

interface Props {
  engines: EngineConfig[];
  officialPersonalities: OfficialPersonalityMeta[];
  duels: Record<string, PersonalityDuelRecord>;
  title?: string;
  allowHuman?: boolean;
  onSelectSide: (side: SideConfig) => void;
  onOpenEngines: () => void;
  onClose: () => void;
}

export function PersonalityPickerModal({
  engines,
  officialPersonalities,
  duels,
  title = 'Choisir un adversaire',
  allowHuman = false,
  onSelectSide,
  onOpenEngines,
  onClose,
}: Props) {
  const [tab, setTab] = useState<'official' | 'engines'>('official');
  const [collection, setCollection] = useState<'all' | 'beginner' | 'grandmaster' | 'celebrity' | 'fantasy' | 'extreme' | 'maia' | 'cercle'>('all');
  const [dialect, setDialect] = useState<'all' | 'rodent4' | 'rodent5' | 'lc0'>('all');
  const [league, setLeague] = useState<'all' | PersonalityLeague>('all');
  const [onlyUnbeaten, setOnlyUnbeaten] = useState(false);
  const [query, setQuery] = useState('');
  const [missingDialect, setMissingDialect] = useState<'rodent4' | 'rodent5' | 'lc0' | null>(null);
  const hasMaia = useMemo(() => officialPersonalities.some((p) => p.collection === 'maia'), [officialPersonalities]);

  const [selectedEngineId, setSelectedEngineId] = useState<string>(engines[0]?.id ?? '');
  const [customFiles, setCustomFiles] = useState<PersonalityFileInfo[]>([]);
  const [customFile, setCustomFile] = useState<string>('');
  const [sfMode, setSfMode] = useState<'max' | 'elo' | 'skill'>('elo');
  const [sfElo, setSfElo] = useState(1800);
  const [sfSkill, setSfSkill] = useState(10);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const selectedEngine = engines.find((e) => e.id === selectedEngineId);

  useEffect(() => {
    if (!selectedEngine || selectedEngine.dialect === 'stockfish') {
      setCustomFiles([]);
      setCustomFile('');
      return;
    }
    let cancelled = false;
    api.listPersonalities(selectedEngine.id)
      .then((list) => {
        if (!cancelled) {
          setCustomFiles(list.filter((f) => !f.official));
          setCustomFile('');
        }
      })
      .catch(() => {
        if (!cancelled) setCustomFiles([]);
      });
    return () => { cancelled = true; };
  }, [selectedEngine]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return officialPersonalities.filter((p) => {
      const col = p.collection ?? 'cercle';
      if (collection !== 'all' && col !== collection) return false;
      if (dialect !== 'all' && p.dialect !== dialect) return false;
      if (league !== 'all' && p.league !== league) return false;
      if (onlyUnbeaten && (duels[p.id]?.wins ?? 0) > 0) return false;
      if (q) {
        const hay = `${p.name} ${p.epithet} ${p.temperament} ${p.originLabel} ${p.favoriteOpenings.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [officialPersonalities, collection, dialect, league, onlyUnbeaten, query, duels]);

  const pickOfficial = (meta: OfficialPersonalityMeta) => {
    const eng = engines.find((e) => e.dialect === meta.dialect);
    if (!eng) {
      setMissingDialect(meta.dialect);
      return;
    }
    setMissingDialect(null);
    onSelectSide({
      kind: 'engine',
      engineId: eng.id,
      personality: meta.fileName,
      personalityMeta: meta,
      displayName: meta.name,
      elo: meta.elo,
    });
    onClose();
  };

  const pickEngine = () => {
    if (!selectedEngine) return;
    if (selectedEngine.dialect === 'stockfish') {
      onSelectSide({
        kind: 'engine',
        engineId: selectedEngine.id,
        displayName: selectedEngine.name,
        ...(sfMode === 'elo' ? { elo: sfElo } : sfMode === 'skill' ? { skillLevel: sfSkill } : {}),
      });
    } else {
      onSelectSide({
        kind: 'engine',
        engineId: selectedEngine.id,
        ...(customFile ? { personality: customFile, displayName: `${selectedEngine.name} · ${customFile.replace(/\.txt$/i, '')}` } : { displayName: selectedEngine.name }),
      });
    }
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal modal-wide" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <div className="row wrap">
            <div className="seg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'official'}
                className={tab === 'official' ? 'on' : ''}
                onClick={() => setTab('official')}
              >
                Personnalités ({officialPersonalities.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'engines'}
                className={tab === 'engines' ? 'on' : ''}
                onClick={() => setTab('engines')}
              >
                Moteurs & Créations
              </button>
            </div>
            <button type="button" className="icon" onClick={onClose} aria-label="Fermer">
              <Icon name="close" size={17} />
            </button>
          </div>
        </div>

        {tab === 'official' ? (
          <>
            <div className={styles.filters}>
              <div className={styles.row}>
                <div className="seg" role="group" aria-label="Collection">
                  {([
                    ['all', 'Tous'],
                    ['beginner', 'Débutants'],
                    ['grandmaster', 'Grands Maîtres'],
                    ['celebrity', 'Célébrités'],
                    ['fantasy', 'Fantasy'],
                    ['extreme', 'Extrêmes'],
                    ...(hasMaia ? [['maia', 'Réseaux Lc0'] as const] : []),
                    ['cercle', 'Le Cercle'],
                  ] as const).map(([v, label]) => (
                    <button key={v} type="button" className={collection === v ? 'on' : ''} onClick={() => setCollection(v)}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Moteur">
                  {([
                    ['all', 'Tous'],
                    ['rodent4', 'Rodent IV'],
                    ['rodent5', 'Rodent V'],
                    ...(hasMaia ? [['lc0', 'Lc0'] as const] : []),
                  ] as const).map(([v, label]) => (
                    <button key={v} type="button" className={dialect === v ? 'on' : ''} onClick={() => setDialect(v)}>
                      {label}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Filtrer par ligue"
                  value={league}
                  onChange={(e) => setLeague(e.target.value as 'all' | PersonalityLeague)}
                >
                  <option value="all">Toutes les ligues</option>
                  {PERSONALITY_LEAGUES.map((l) => (
                    <option key={l.id} value={l.id}>{l.shortLabel} ({l.rangeLabel})</option>
                  ))}
                </select>
                <label className="check small">
                  <input type="checkbox" checked={onlyUnbeaten} onChange={(e) => setOnlyUnbeaten(e.target.checked)} />
                  À vaincre
                </label>
                <div className={styles.searchWrap}>
                  <Icon name="search" size={14} className={styles.searchIcon} />
                  <input
                    type="search"
                    className={styles.searchInput}
                    placeholder="Rechercher…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Rechercher un joueur"
                  />
                </div>
              </div>
            </div>

            {missingDialect && (
              <div className="banner err" role="alert">
                <span>Aucun moteur {dialectLabel(missingDialect)} n’est configuré pour jouer ce personnage.</span>
                <button type="button" className="link" onClick={() => { onClose(); onOpenEngines(); }}>
                  Configurer les moteurs
                </button>
              </div>
            )}

            {filtered.length === 0 ? (
              <p className="muted">Aucune personnalité ne correspond à ces filtres.</p>
            ) : (
              <div className={styles.grid}>
                {filtered.map((meta) => (
                  <PersonalityCard
                    key={meta.id}
                    meta={meta}
                    duel={duels[meta.id]}
                    compact
                    onSelect={pickOfficial}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className={styles.engineList}>
            {allowHuman && (
              <div className={styles.engineCard}>
                <div className={styles.engineHead}>
                  <div>
                    <strong>Joueur humain</strong>
                    <div className="muted small">Jouer à deux sur le même écran ou analyser librement.</div>
                  </div>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => { onSelectSide({ kind: 'human' }); onClose(); }}
                  >
                    Choisir Humain
                  </button>
                </div>
              </div>
            )}

            {engines.length === 0 ? (
              <div className={styles.engineCard}>
                <p className="muted">Aucun moteur UCI configuré.</p>
                <button type="button" className="primary" onClick={() => { onClose(); onOpenEngines(); }}>
                  Ajouter un moteur UCI
                </button>
              </div>
            ) : (
              <div className={styles.engineCard}>
                <div className={styles.engineHead}>
                  <label className="field-inline">
                    <span>Moteur UCI</span>
                    <select value={selectedEngineId} onChange={(e) => setSelectedEngineId(e.target.value)}>
                      {engines.map((e) => (
                        <option key={e.id} value={e.id}>{e.name}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" onClick={() => { onClose(); onOpenEngines(); }}>
                    <Icon name="engine" size={14} />
                    Gérer les moteurs
                  </button>
                </div>

                {selectedEngine?.dialect === 'stockfish' ? (
                  <div className="row wrap">
                    <select
                      aria-label="Mode de force Stockfish"
                      value={sfMode}
                      onChange={(e) => setSfMode(e.target.value as 'max' | 'elo' | 'skill')}
                    >
                      <option value="elo">Elo limité (1320–3190)</option>
                      <option value="skill">Niveau (0–20)</option>
                      <option value="max">Force maximale</option>
                    </select>
                    {sfMode === 'elo' && (
                      <input
                        className="mono"
                        type="number"
                        min={1320}
                        max={3190}
                        step={50}
                        style={{ width: 92 }}
                        value={sfElo}
                        onChange={(e) => setSfElo(Math.min(3190, Math.max(1320, Number(e.target.value) || 1320)))}
                        aria-label="Elo Stockfish"
                      />
                    )}
                    {sfMode === 'skill' && (
                      <input
                        className="mono"
                        type="number"
                        min={0}
                        max={20}
                        step={1}
                        style={{ width: 72 }}
                        value={sfSkill}
                        onChange={(e) => setSfSkill(Math.min(20, Math.max(0, Number(e.target.value) || 0)))}
                        aria-label="Niveau Stockfish"
                      />
                    )}
                  </div>
                ) : (
                  <label className="field-inline">
                    <span>Création personnelle</span>
                    <select value={customFile} onChange={(e) => setCustomFile(e.target.value)}>
                      <option value="">Réglage par défaut du moteur</option>
                      {customFiles.map((f) => (
                        <option key={`${f.origin}:${f.fileName}`} value={f.fileName}>
                          {f.fileName.replace(/\.txt$/i, '')}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="row">
                  <button type="button" className="primary" onClick={pickEngine}>
                    <Icon name="check" size={15} />
                    Sélectionner ce moteur
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
