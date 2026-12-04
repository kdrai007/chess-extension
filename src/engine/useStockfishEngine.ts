import { useCallback, useEffect, useRef, useState } from 'react';
import type { EngineLine } from '../types/chess';
import { convertUciPvToSan } from '../utils/chessHelpers';

interface UseStockfishOptions {
  fen: string;
  depth: number;
  multiPv: number;
  threads: number;
  hashMb: number;
  enabled: boolean;
}

export interface StockfishState {
  isAnalyzing: boolean;
  ready: boolean;
  lines: EngineLine[];
  bestMove: string | null;
  uciLog: string[];
  restartAnalysis: () => void;
  stopAnalysis: () => void;
}

export function useStockfishEngine({
  fen,
  depth,
  multiPv,
  threads,
  hashMb,
  enabled,
}: UseStockfishOptions): StockfishState {
  const workerRef = useRef<Worker | null>(null);
  const fenRef = useRef(fen);
  fenRef.current = fen;

  const [ready, setReady] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [bestMove, setBestMove] = useState<string | null>(null);
  const [uciLog, setUciLog] = useState<string[]>([]);

  const appendLog = useCallback((entry: string) => {
    setUciLog((prev) => {
      const next = [...prev, entry];
      return next.length > 48 ? next.slice(next.length - 48) : next;
    });
  }, []);

  const sendCmd = useCallback(
    (cmd: string) => {
      if (!workerRef.current) return;
      appendLog(`> ${cmd}`);
      workerRef.current.postMessage(cmd);
    },
    [appendLog]
  );

  useEffect(() => {
    const worker = new Worker(new URL('./uciWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<string>) => {
      const line = String(event.data || '').trim();
      if (!line) return;

      appendLog(`< ${line}`);

      if (line === 'uciok') {
        worker.postMessage('isready');
        return;
      }

      if (line === 'readyok') {
        setReady(true);
        return;
      }

      if (line.startsWith('info ')) {
        const depthMatch = line.match(/\bdepth\s+(\d+)/);
        const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
        const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
        const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
        const nodesMatch = line.match(/\bnodes\s+(\d+)/);
        const npsMatch = line.match(/\bnps\s+(\d+)/);
        const pvMatch = line.match(/\bpv\s+(.+)$/);

        if (!depthMatch || !pvMatch) return;

        const currentActiveFen = fenRef.current;
        const sideToMove = currentActiveFen.split(' ')[1] === 'b' ? -1 : 1;
        // Convert engine side-to-move score into White-perspective evaluation (standard UI convention)
        const rawCp = cpMatch ? Number(cpMatch[1]) * sideToMove : null;
        const rawMate = mateMatch ? Number(mateMatch[1]) * sideToMove : null;
        const pvUci = pvMatch[1].trim().split(/\s+/).slice(0, 8);
        const pvSan = convertUciPvToSan(currentActiveFen, pvUci);

        const parsed: EngineLine = {
          multipv: multipvMatch ? Number(multipvMatch[1]) : 1,
          depth: Number(depthMatch[1]),
          scoreCp: rawCp,
          mateIn: rawMate,
          pvUci,
          pvSan,
          nodes: nodesMatch ? Number(nodesMatch[1]) : 0,
          nps: npsMatch ? Number(npsMatch[1]) : 0,
        };

        setLines((prev) => {
          const map = new Map<number, EngineLine>();
          for (const item of prev) {
            map.set(item.multipv, item);
          }
          map.set(parsed.multipv, parsed);
          return Array.from(map.values()).sort((a, b) => a.multipv - b.multipv);
        });
        return;
      }

      if (line.startsWith('bestmove ')) {
        const bm = line.split(/\s+/)[1];
        setBestMove(bm && bm !== '(none)' ? bm : null);
        setIsAnalyzing(false);
      }
    };

    worker.postMessage('uci');

    return () => {
      worker.postMessage('stop');
      worker.terminate();
      workerRef.current = null;
    };
  }, [appendLog]);

  const startSearch = useCallback(() => {
    if (!workerRef.current || !ready) return;
    setLines([]);
    setBestMove(null);
    setIsAnalyzing(true);
    sendCmd('stop');
    sendCmd(`setoption name Threads value ${threads}`);
    sendCmd(`setoption name Hash value ${hashMb}`);
    sendCmd(`setoption name MultiPV value ${multiPv}`);
    sendCmd(`position fen ${fen}`);
    sendCmd(`go depth ${depth}`);
  }, [ready, threads, hashMb, multiPv, fen, depth, sendCmd]);

  const stopAnalysis = useCallback(() => {
    if (!workerRef.current) return;
    sendCmd('stop');
    setIsAnalyzing(false);
  }, [sendCmd]);

  useEffect(() => {
    if (!ready) return;
    if (enabled) {
      startSearch();
    } else {
      stopAnalysis();
    }
  }, [ready, enabled, fen, depth, multiPv, threads, hashMb, startSearch, stopAnalysis]);

  return {
    isAnalyzing,
    ready,
    lines,
    bestMove,
    uciLog,
    restartAnalysis: startSearch,
    stopAnalysis,
  };
}
