import { useState, useRef, useEffect } from 'react';
import { FaceAnalyzer, FaceMetrics } from '../services/faceAnalyzer';
import { getGeminiAnalysis, GeminiResult } from '../services/geminiService';
import { Camera, Upload, Sparkles, AlertCircle, Swords } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface PlayerState {
  image: string | null;
  metrics: FaceMetrics | null;
  finalScore: number | null;
  loading: boolean;
  error: string | null;
  gender: 'male' | 'female';
}

export default function MogBattle({ analyzer }: { analyzer: FaceAnalyzer | null }) {
  const [player1, setPlayer1] = useState<PlayerState>({ image: null, metrics: null, finalScore: null, loading: false, error: null, gender: 'male' });
  const [player2, setPlayer2] = useState<PlayerState>({ image: null, metrics: null, finalScore: null, loading: false, error: null, gender: 'male' });
  
  const fileInput1Ref = useRef<HTMLInputElement>(null);
  const fileInput2Ref = useRef<HTMLInputElement>(null);
  
  const img1Ref = useRef<HTMLImageElement>(null);
  const img2Ref = useRef<HTMLImageElement>(null);
  
  const canvas1Ref = useRef<HTMLCanvasElement>(null);
  const canvas2Ref = useRef<HTMLCanvasElement>(null);

  const handleFileUpload = (playerNum: 1 | 2, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const imgData = event.target?.result as string;
        if (playerNum === 1) {
          setPlayer1({ image: imgData, metrics: null, finalScore: null, loading: false, error: null });
        } else {
          setPlayer2({ image: imgData, metrics: null, finalScore: null, loading: false, error: null });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzePlayer = async (playerNum: 1 | 2) => {
    if (!analyzer) return;
    
    const imgRef = playerNum === 1 ? img1Ref : img2Ref;
    const canvasRef = playerNum === 1 ? canvas1Ref : canvas2Ref;
    const setPlayer = playerNum === 1 ? setPlayer1 : setPlayer2;
    const player = playerNum === 1 ? player1 : player2;

    if (!imgRef.current || !imgRef.current.complete || imgRef.current.naturalWidth === 0) return;

    if (canvasRef.current) {
      canvasRef.current.width = imgRef.current.naturalWidth;
      canvasRef.current.height = imgRef.current.naturalHeight;
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.drawImage(imgRef.current, 0, 0);
      }
    }

    setPlayer(prev => ({ ...prev, loading: true, error: null, metrics: null, finalScore: null }));

    try {
      const result = await analyzer.analyzeFaceMath(imgRef.current, player.gender);
      if (result) {
        setPlayer(prev => ({ ...prev, metrics: result }));

        try {
          const geminiResult = await getGeminiAnalysis(result, imgRef.current.src);
          setPlayer(prev => ({ ...prev, finalScore: geminiResult.finalScore, loading: false }));
        } catch (aiErr) {
          console.error("AI Analysis failed:", aiErr);
          setPlayer(prev => ({ ...prev, finalScore: result.baseScore, loading: false }));
        }
      } else {
        setPlayer(prev => ({ ...prev, error: "Пожалуйста, уберите надписи с лица и сделайте фото посветлее, ИИ вас не видит!", loading: false }));
      }
    } catch (err: any) {
      console.error("Analysis error:", err);
      setPlayer(prev => ({ ...prev, error: err.message || "Ошибка анализа.", loading: false }));
    }
  };

  // Trigger analysis when image or gender changes
  useEffect(() => {
    if (player1.image && !player1.loading) {
      analyzePlayer(1);
    }
  }, [player1.image, player1.gender]);

  useEffect(() => {
    if (player2.image && !player2.loading) {
      analyzePlayer(2);
    }
  }, [player2.image, player2.gender]);

  // Apply MOGGED effect when both are analyzed
  useEffect(() => {
    if (player1.finalScore !== null && player2.finalScore !== null) {
      const p1Score = player1.finalScore;
      const p2Score = player2.finalScore;
      
      if (p1Score > p2Score) {
        // Player 2 is mogged
        if (canvas2Ref.current && player2.metrics) {
          analyzer?.applyMoggedEffect(canvas2Ref.current, player2.metrics.landmarks);
        }
      } else if (p2Score > p1Score) {
        // Player 1 is mogged
        if (canvas1Ref.current && player1.metrics) {
          analyzer?.applyMoggedEffect(canvas1Ref.current, player1.metrics.landmarks);
        }
      }
    }
  }, [player1.finalScore, player2.finalScore]);

  const renderPlayerCard = (num: 1 | 2) => {
    const player = num === 1 ? player1 : player2;
    const fileRef = num === 1 ? fileInput1Ref : fileInput2Ref;
    const imgRef = num === 1 ? img1Ref : img2Ref;
    const canvasRef = num === 1 ? canvas1Ref : canvas2Ref;

    return (
      <div className="flex flex-col gap-4">
        <div className="flex justify-between items-center">
          <h3 className="text-xl font-bold text-white">Challenger {num}</h3>
          {player.finalScore !== null && (
            <div className="text-2xl font-black text-orange-500">{Math.round(player.finalScore)}</div>
          )}
        </div>
        
        {/* Gender Toggle for Player */}
        <div className="flex items-center bg-white/5 rounded-full p-1 border border-white/10 self-start">
          <button
            onClick={() => setPlayer(prev => ({ ...prev, gender: 'male' }))}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
              player.gender === 'male' 
                ? 'bg-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.3)]' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Male
          </button>
          <button
            onClick={() => setPlayer(prev => ({ ...prev, gender: 'female' }))}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
              player.gender === 'female' 
                ? 'bg-pink-500 text-white shadow-[0_0_10px_rgba(236,72,153,0.3)]' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Female
          </button>
        </div>

        <div 
          className={`relative aspect-[3/4] rounded-3xl border-2 border-dashed transition-all duration-500 overflow-hidden group
            ${player.image ? 'border-orange-500/50' : 'border-white/10 hover:border-white/20 bg-white/5'}
          `}
        >
          {player.image ? (
            <>
              <img 
                ref={imgRef}
                src={player.image} 
                alt={`Player ${num}`} 
                className="hidden"
                onLoad={() => analyzePlayer(num)}
              />
              <canvas 
                ref={canvasRef}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <button 
                  onClick={() => fileRef.current?.click()}
                  className="px-6 py-3 bg-white text-black rounded-full font-semibold flex items-center gap-2 transform translate-y-4 group-hover:translate-y-0 transition-transform"
                >
                  <Upload className="w-4 h-4" />
                  Сменить фото
                </button>
              </div>
            </>
          ) : (
            <div 
              className="w-full h-full flex flex-col items-center justify-center cursor-pointer"
              onClick={() => fileRef.current?.click()}
            >
              <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Camera className="w-8 h-8 text-gray-400" />
              </div>
              <p className="text-gray-400 font-medium">Загрузить фото</p>
            </div>
          )}
          
          {player.loading && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center">
              <div className="flex flex-col items-center gap-4">
                <div className="w-12 h-12 border-4 border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
                <p className="text-orange-400 font-mono text-xs animate-pulse">ANALYZING...</p>
              </div>
            </div>
          )}
        </div>

        {player.error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-2 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <p>{player.error}</p>
          </div>
        )}

        <input 
          type="file" 
          ref={fileRef}
          className="hidden" 
          accept="image/*"
          onChange={(e) => handleFileUpload(num, e)}
        />
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto">
      <div className="text-center mb-12">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-red-500/30 bg-red-500/10 text-red-400 font-black tracking-widest uppercase mb-4">
          <Swords className="w-5 h-5" />
          MOG BATTLE MODE
        </div>
        <p className="text-gray-400 max-w-xl mx-auto">
          Загрузите два фото. Нейросеть проанализирует пропорции и вынесет вердикт. Проигравший получает плашку MOGGED.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-16 relative">
        {renderPlayerCard(1)}
        
        <div className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-black border border-white/10 items-center justify-center z-10">
          <span className="text-gray-500 font-black italic text-xl">VS</span>
        </div>

        {renderPlayerCard(2)}
      </div>
      
      {player1.finalScore !== null && player2.finalScore !== null && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-12 p-8 rounded-3xl bg-white/5 border border-white/10 text-center"
        >
          <h2 className="text-3xl font-black mb-2">
            {player1.finalScore > player2.finalScore ? "CHALLENGER 1 WINS" : 
             player2.finalScore > player1.finalScore ? "CHALLENGER 2 WINS" : "TIE"}
          </h2>
          <p className="text-gray-400 mb-6">
            {player1.finalScore > player2.finalScore ? "Challenger 2 has been mogged." : 
             player2.finalScore > player1.finalScore ? "Challenger 1 has been mogged." : "Both have equal aesthetic scores."}
          </p>
          
          {(player1.finalScore !== player2.finalScore) && (
            <button
              onClick={() => {
                const loserCanvas = player1.finalScore > player2.finalScore ? canvas2Ref.current : canvas1Ref.current;
                if (loserCanvas) {
                  const link = document.createElement('a');
                  link.download = 'mogged.png';
                  link.href = loserCanvas.toDataURL('image/png');
                  link.click();
                }
              }}
              className="px-6 py-3 bg-red-500 hover:bg-red-600 text-white rounded-full font-bold transition-colors"
            >
              Скачать результат (MOGGED)
            </button>
          )}
        </motion.div>
      )}
    </div>
  );
}
