import { useCallback, useEffect, useRef, useState } from 'react';

import { topHardModel } from '../ai/catalog';
import { createMoveAnalysisClient } from '../ai/moveAnalysisClient';
import type { MoveGradeResult } from '../ai/moveGrades';
import { encodeModelCard, privateView } from '../ai/modelAction';
import { SUITS, type GameAction, type GameState } from '../game/types';

type Feedback = { readonly label: string } & (
  | { readonly status: 'pending' | 'unavailable' }
  | { readonly status: 'graded'; readonly grade: MoveGradeResult }
);

type Client = ReturnType<typeof createMoveAnalysisClient>;

export function useMoveAnalysis(state: GameState, enabled: boolean, canEvaluate: boolean) {
  const [analyzer, setAnalyzer] = useState(false);
  const [suggestor, setSuggestor] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [preview, setPreview] = useState<{
    state: GameState;
    results?: readonly MoveGradeResult[];
  } | null>(null);
  const client = useRef<Client | null>(null);
  const evaluations = useRef(new WeakMap<GameState, Promise<readonly MoveGradeResult[]>>());
  const lastReview = useRef(0);

  const evaluate = useCallback((snapshot: GameState) => {
    const cache = evaluations.current;
    const results = cache.get(snapshot);
    if (results) return results;
    const started = (async () => {
      if (!client.current || client.current.closed) client.current = createMoveAnalysisClient();
      return client.current.evaluate(privateView(snapshot, topHardModel));
    })().catch((error: unknown) => {
      cache.delete(snapshot);
      throw error;
    });
    cache.set(snapshot, started);
    return started;
  }, []);

  useEffect(() => () => {
    lastReview.current++;
    client.current?.close();
    client.current = null;
  }, []);

  useEffect(() => {
    if (!enabled || !suggestor || !canEvaluate) return;
    let current = true;
    void evaluate(state).then(
      (results) => { if (current) setPreview({ state, results }); },
      () => { if (current) setPreview({ state }); },
    );
    return () => { current = false; };
  }, [state, enabled, suggestor, canEvaluate, evaluate]);

  function review(action: GameAction, label: string) {
    if (!enabled || !analyzer || !canEvaluate) return;
    const code = optionCode(state, action);
    if (code === undefined) return;
    const sequence = ++lastReview.current;
    setFeedback({ label, status: 'pending' });
    void evaluate(state).then(
      (results) => {
        if (sequence !== lastReview.current) return;
        const grade = results.find((row) => row.action === code);
        setFeedback(grade ? { label, grade, status: 'graded' } : { label, status: 'unavailable' });
      },
      () => {
        if (sequence === lastReview.current) setFeedback({ label, status: 'unavailable' });
      },
    );
  }

  function toggleAnalyzer() {
    lastReview.current++;
    setFeedback(null);
    setAnalyzer(!analyzer);
  }

  function reset() {
    lastReview.current++;
    client.current?.close();
    client.current = null;
    evaluations.current = new WeakMap();
    setAnalyzer(false);
    setSuggestor(false);
    setFeedback(null);
    setPreview(null);
  }

  const showingSuggestions = enabled && suggestor && canEvaluate;
  const currentPreview = showingSuggestions && preview?.state === state ? preview : null;
  return {
    analyzer: enabled && analyzer,
    suggestor: enabled && suggestor,
    feedback: enabled && analyzer ? feedback : null,
    preview: showingSuggestions ? currentPreview ? currentPreview.results ? 'ready' : 'unavailable' : 'pending' : null,
    gradeBefore: (action: GameAction) => currentPreview?.results?.find(
      (row) => row.action === optionCode(state, action),
    ),
    toggleAnalyzer,
    toggleSuggestor: () => {
      setPreview(null);
      setSuggestor(!suggestor);
    },
    review,
    evaluate,
    reset,
  } as const;
}

function optionCode(state: GameState, action: GameAction): number | undefined {
  if (action.type === 'PLACE_BID') return action.bid;
  if (action.type === 'CHOOSE_TRUMP') return SUITS.indexOf(action.suit);
  if (action.type === 'PLAY_CARD') {
    const card = state.hands.human.find(({ id }) => id === action.cardId);
    return card && encodeModelCard(card);
  }
}
