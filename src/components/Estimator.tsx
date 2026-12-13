import { useMemo, useState } from 'react';
import {
  EMPTY_ESTIMATOR,
  PROJECT_PHASES,
  PROJECT_TYPES,
  PROPERTY_TYPES,
  SERVICE_AREAS,
  evaluateEstimator,
  type EstimatorInput,
  type EstimatorResult,
} from '../shared/estimator';

export function Estimator({ onUse }: { onUse: (result: EstimatorResult) => void }) {
  const [input, setInput] = useState<EstimatorInput>(EMPTY_ESTIMATOR);
  const result = useMemo(() => evaluateEstimator(input), [input]);

  function set<K extends keyof EstimatorInput>(key: K, value: EstimatorInput[K]) {
    setInput((current) => ({ ...current, [key]: value }));
  }

  return (
    <section className="section" id="bid-readiness">
      <div className="wrap">
        <p className="mono eyebrow">Free sample</p>
        <h2 style={{ fontSize: 'clamp(2rem, 4vw, 3.2rem)', maxWidth: '16ch' }}>Project scope & bid readiness</h2>
        <div className="rule" />
        <p className="lede">
          See whether a commercial or residential package is ready for CruzElectric’s estimating desk. The score is a checklist, not a price.
        </p>
        <div className="checklist" style={{ marginTop: 28 }}>
          <div className="choices">
            <fieldset className="choice-row">
              <legend className="mono eyebrow">Project</legend>
              {PROJECT_TYPES.map((item) => (
                <label className="choice" key={item.id}>
                  <input type="radio" name="projectType" checked={input.projectType === item.id} onChange={() => set('projectType', item.id)} />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="choice-row">
              <legend className="mono eyebrow">Property</legend>
              <div className="grid-2">
                {PROPERTY_TYPES.map((item) => (
                  <label className="choice" key={item.id}>
                    <input type="radio" name="propertyType" checked={input.propertyType === item.id} onChange={() => set('propertyType', item.id)} />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="choice-row">
              <legend className="mono eyebrow">Where</legend>
              {SERVICE_AREAS.map((item) => (
                <label className="choice" key={item.id}>
                  <input type="radio" name="area" checked={input.area === item.id} onChange={() => set('area', item.id)} />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="choice-row">
              <legend className="mono eyebrow">Phase</legend>
              {PROJECT_PHASES.map((item) => (
                <label className="choice" key={item.id}>
                  <input type="radio" name="phase" checked={input.phase === item.id} onChange={() => set('phase', item.id)} />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>
            <div className="choice-row">
              <p className="mono eyebrow">Already in hand</p>
              {[
                ['hasDrawings', 'Drawings or a written scope'],
                ['hasPanelSchedule', 'Panel schedule'],
                ['hasPhotos', 'Photos of the gear or rooms'],
                ['hasSpecs', 'Specifications or a fixture schedule'],
                ['hasTimeline', 'A timeline for pricing or the work'],
                ['hasSiteAccess', 'Site access notes'],
              ].map(([key, label]) => (
                <label className="check" key={key}>
                  <input
                    type="checkbox"
                    checked={Boolean(input[key as keyof EstimatorInput])}
                    onChange={(event) => set(key as keyof EstimatorInput, event.target.checked as never)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
          <aside className="score-panel" aria-live="polite">
            <div className="score-row">
              <div className="score-ring" style={{ ['--p' as string]: result.score }} aria-hidden="true">
                <span>{result.score}</span>
              </div>
              <div>
                <p className="mono eyebrow">{result.label}</p>
                <h3 style={{ fontSize: '1.7rem' }}>{result.score} / 100</h3>
              </div>
            </div>
            <p>{result.summary}</p>
            <ul className="ready-list">
              {result.items.map((item) => (
                <li key={item.id}>
                  <span className={item.ready ? 'dot on' : 'dot'} />
                  <span><strong>{item.label}.</strong> {item.detail}</span>
                </li>
              ))}
            </ul>
            <p>{result.nextStep}</p>
            <button
              className="btn"
              type="button"
              onClick={() => {
                onUse(result);
                document.getElementById('request')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
              }}
            >
              Use this checklist in a request
            </button>
          </aside>
        </div>
      </div>
    </section>
  );
}
