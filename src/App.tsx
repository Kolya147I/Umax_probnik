import { useState, useRef, useEffect } from 'react';
import { FaceAnalyzer, FaceMetrics } from './services/faceAnalyzer';
import { getGeminiAnalysis } from './services/geminiService';
import { Camera, Upload, Sparkles, CheckCircle2, AlertCircle, Brain, Wand2, User, Swords } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import MogBattle from './components/MogBattle';

export default function App() {
  const [mode, setMode] = useState<'single' | 'battle'>('single');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [image, setImage] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<FaceMetrics | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [finalAiScore, setFinalAiScore] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const analyzerRef = useRef<FaceAnalyzer | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const init = async () => {
      try {
        const analyzer = new FaceAnalyzer();
        await analyzer.initAnalyzer();
        analyzerRef.current = analyzer;
        setInitializing(false);
      } catch (err) {
        console.error("Failed to init analyzer:", err);
        setError("Не удалось инициализировать MediaPipe. Проверьте подключение к интернету.");
        setInitializing(false);
      }
    };
    init();
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setImage(event.target?.result as string);
        setMetrics(null);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzeImage = async () => {
    if (!imgRef.current || !analyzerRef.current || initializing) return;
    
    // Проверяем, загружена ли картинка полностью
    if (!imgRef.current.complete || imgRef.current.naturalWidth === 0) {
      return;
    }

    setMetrics(null);
    setAiAnalysis(null);
    setFinalAiScore(null);
    setLoading(true);
    setError(null);

    try {
      const result = await analyzerRef.current.analyzeFaceMath(imgRef.current, gender);
      if (result) {
        setMetrics(result);
        
        if (canvasRef.current && imgRef.current) {
          canvasRef.current.width = imgRef.current.naturalWidth;
          canvasRef.current.height = imgRef.current.naturalHeight;
          analyzerRef.current.drawLandmarks(canvasRef.current, result.landmarks);
        }

        setIsAiLoading(true);
        try {
          const geminiResult = await getGeminiAnalysis(result, imgRef.current.src);
          setAiAnalysis(geminiResult.analysis);
          setFinalAiScore(geminiResult.finalScore);
        } catch (aiErr) {
          console.error("AI Analysis failed:", aiErr);
          setAiAnalysis("Не удалось получить детальный разбор от ИИ. Математические данные доступны выше.");
          setFinalAiScore(result.baseScore);
        } finally {
          setIsAiLoading(false);
        }
      } else {
        setError("Пожалуйста, уберите надписи с лица и сделайте фото посветлее, ИИ вас не видит!");
      }
    } catch (err: any) {
      console.error("Analysis error:", err);
      setError(err.message || "Ошибка при обработке изображения. Попробуйте обновить страницу.");
    } finally {
      setLoading(false);
    }
  };

  // Автоматический запуск анализа при смене фото или завершении инициализации
  useEffect(() => {
    if (image && !initializing) {
      analyzeImage();
    }
  }, [image, initializing]);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans selection:bg-orange-500/30">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-orange-500/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full" />
      </div>

      <main className="relative z-10 max-w-6xl mx-auto px-6 py-12">
        <header className="text-center mb-12">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-white/5 text-xs font-mono tracking-widest uppercase mb-4"
          >
            <Sparkles className="w-3 h-3 text-orange-400" />
            MediaPipe Integration Proof
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-5xl md:text-7xl font-bold tracking-tighter mb-6"
          >
            Real-Time <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-orange-600">Landmarks</span>
          </motion.h1>
          
          <div className="flex justify-center gap-4 mt-8">
            {/* Gender Toggle */}
            <div className="flex items-center bg-white/5 rounded-full p-1 border border-white/10 mr-4">
              <button
                onClick={() => setGender('male')}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
                  gender === 'male' 
                    ? 'bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.3)]' 
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                Male
              </button>
              <button
                onClick={() => setGender('female')}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
                  gender === 'female' 
                    ? 'bg-pink-500 text-white shadow-[0_0_15px_rgba(236,72,153,0.3)]' 
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                Female
              </button>
            </div>

            <button
              onClick={() => setMode('single')}
              className={`flex items-center gap-2 px-6 py-3 rounded-full font-semibold transition-all ${
                mode === 'single' 
                  ? 'bg-white text-black' 
                  : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              <User className="w-4 h-4" />
              Single Analysis
            </button>
            <button
              onClick={() => setMode('battle')}
              className={`flex items-center gap-2 px-6 py-3 rounded-full font-semibold transition-all ${
                mode === 'battle' 
                  ? 'bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.3)]' 
                  : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              <Swords className="w-4 h-4" />
              Mog Battle
            </button>
          </div>
        </header>

        {mode === 'single' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 items-start">
          {/* Upload Section */}
          <section className="lg:col-span-2 space-y-6">
            <div 
              className={`relative aspect-[3/4] rounded-3xl border-2 border-dashed transition-all duration-500 overflow-hidden group
                ${image ? 'border-orange-500/50' : 'border-white/10 hover:border-white/20 bg-white/5'}
              `}
            >
              {image ? (
                <>
                  <img 
                    ref={imgRef}
                    src={image} 
                    alt="Target" 
                    className="w-full h-full object-cover"
                    onLoad={analyzeImage}
                  />
                  <canvas 
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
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
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <Camera className="w-8 h-8 text-gray-400" />
                  </div>
                  <p className="text-gray-400 font-medium">Нажмите для загрузки</p>
                  <p className="text-gray-600 text-sm mt-1">PNG, JPG до 5MB</p>
                </div>
              )}
              
              {loading && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center">
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
                    <p className="text-orange-400 font-mono text-xs animate-pulse">EXTRACTING 478 LANDMARKS...</p>
                  </div>
                </div>
              )}

              {initializing && (
                <div className="absolute inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center">
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    <div className="text-center">
                      <p className="text-white font-mono text-[10px] tracking-widest uppercase">Initializing Neural Network...</p>
                      <p className="text-gray-500 text-[8px] mt-2 max-w-[200px]">
                        TFLite XNNPACK delegate creation is a normal part of the startup process.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-3 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0" />
                <div className="flex-1">
                  <p className="font-medium">Внимание</p>
                  <p className="opacity-80">{error}</p>
                </div>
                <button 
                  onClick={analyzeImage}
                  className="px-3 py-1 bg-red-500/20 hover:bg-red-500/30 rounded-lg text-xs transition-colors"
                >
                  Повторить
                </button>
              </motion.div>
            )}

            {/* Raw Data Table */}
            <AnimatePresence>
              {metrics && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-6 rounded-3xl bg-white/5 border border-white/10"
                >
                  <h3 className="text-sm font-mono text-gray-500 uppercase tracking-widest mb-4">Raw Landmark Data (First 50 points)</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                    {metrics.landmarks.slice(0, 50).map((pt, i) => (
                      <div key={i} className="p-2 rounded bg-black/40 border border-white/5 text-[10px] font-mono">
                        <div className="text-orange-500 mb-1">ID: {i}</div>
                        <div className="text-gray-400">X: {pt.x.toFixed(4)}</div>
                        <div className="text-gray-400">Y: {pt.y.toFixed(4)}</div>
                        <div className="text-gray-400">Z: {pt.z.toFixed(4)}</div>
                      </div>
                    ))}
                    <div className="col-span-full text-center py-4 text-gray-600 text-[10px] uppercase">
                      + {metrics.landmarks.length - 50} more points detected
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <input 
              type="file" 
              ref={fileInputRef}
              className="hidden" 
              accept="image/*"
              onChange={handleFileUpload}
            />
          </section>

          {/* Results Section */}
          <section className="space-y-8">
            <AnimatePresence>
              {metrics ? (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-8"
                >
                  <div className="p-8 rounded-3xl bg-white/5 border border-white/10 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 text-right">
                      <div className="text-xs font-mono text-gray-500 uppercase">
                        {finalAiScore !== null ? 'Final AI Score' : 'Raw Math Score'}
                      </div>
                      <div className="text-4xl font-bold text-orange-500">
                        {finalAiScore !== null ? finalAiScore : metrics.baseScore}
                        <span className="text-sm text-gray-600">/100</span>
                      </div>
                    </div>
                    
                    <h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-green-500" />
                      Math Base Score: {metrics.baseScore}/80
                    </h3>

                    <div className="space-y-6">
                      <MetricRow 
                        label="Symmetry" 
                        percent={metrics.details.symmetry} 
                        desc="Left vs Right Balance"
                      />
                      <MetricRow 
                        label="Facial Thirds" 
                        percent={metrics.details.facialThirds} 
                        desc="Upper / Middle / Lower"
                      />
                      <MetricRow 
                        label="Golden Ratio" 
                        percent={metrics.details.goldenRatio} 
                        desc="Eyes and Mouth Proportions"
                      />
                      <MetricRow 
                        label="Structure (FWHR)" 
                        percent={Math.min(100, Math.max(0, 100 - Math.abs(metrics.details.fwhr - (gender === 'male' ? 1.95 : 1.75)) * 100))} 
                        desc={`Ratio: ${metrics.details.fwhr} (Ideal: ${gender === 'male' ? '1.95' : '1.75'})`}
                      />
                      <MetricRow 
                        label="Dimorphism" 
                        percent={metrics.details.dimorphism} 
                        desc="Jaw to Cheek Ratio"
                      />
                    </div>
                  </div>

                  <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
                    <h4 className="text-xs font-mono text-gray-500 uppercase mb-3">Model Info</h4>
                    <div className="space-y-2 text-[11px] font-mono text-gray-400">
                      <div className="flex justify-between">
                        <span>Vision:</span>
                        <span className="text-white">MediaPipe FaceLandmarker</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Analysis:</span>
                        <span className="text-white">Gemini 3.1 Flash</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Points:</span>
                        <span className="text-white">478 (3D)</span>
                      </div>
                    </div>
                  </div>

                  {/* AI Analysis Section */}
                  <AnimatePresence>
                    {(isAiLoading || aiAnalysis) && (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-8 rounded-3xl bg-gradient-to-br from-orange-500/10 to-blue-500/10 border border-white/10 relative overflow-hidden"
                      >
                        <div className="absolute top-0 right-0 p-4 opacity-10">
                          <Brain className="w-24 h-24" />
                        </div>

                        <h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
                          <Wand2 className="w-5 h-5 text-orange-400" />
                          AI Aesthetic Analysis
                        </h3>

                        {isAiLoading ? (
                          <div className="space-y-4 py-4">
                            <div className="h-4 w-3/4 bg-white/5 rounded animate-pulse" />
                            <div className="h-4 w-full bg-white/5 rounded animate-pulse" />
                            <div className="h-4 w-5/6 bg-white/5 rounded animate-pulse" />
                            <p className="text-xs font-mono text-orange-500/50 animate-pulse uppercase tracking-widest">
                              Gemini is processing proportions...
                            </p>
                          </div>
                        ) : (
                          <div className="prose prose-invert prose-sm max-w-none text-gray-300 leading-relaxed">
                            <div className="markdown-body">
                              <ReactMarkdown>{aiAnalysis}</ReactMarkdown>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ) : (
                <motion.div 
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="h-full flex flex-col items-center justify-center text-center p-12 border border-white/5 rounded-3xl bg-white/[0.02]"
                >
                  <div className="w-12 h-12 rounded-full border border-white/10 flex items-center justify-center mb-4">
                    <Sparkles className="w-6 h-6 text-gray-600" />
                  </div>
                  <h3 className="text-gray-500 font-medium">Waiting for data</h3>
                  <p className="text-gray-600 text-sm mt-2">
                    Upload a portrait to see the neural network in action.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
        ) : (
          <MogBattle analyzer={analyzerRef.current} />
        )}
      </main>
    </div>
  );
}

function MetricRow({ label, percent, desc }: { 
  label: string; 
  percent: number; 
  desc: string;
}) {
  const accuracy = Math.max(0, Math.min(100, percent));
  
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-end">
        <div>
          <div className="text-sm font-medium text-gray-200">{label}</div>
          <div className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">{desc}</div>
        </div>
        <div className="text-right">
          <div className="text-sm font-mono text-orange-400">{Math.round(accuracy)}%</div>
        </div>
      </div>
      <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${accuracy}%` }}
          className={`h-full rounded-full ${accuracy > 90 ? 'bg-green-500' : accuracy > 70 ? 'bg-orange-500' : 'bg-red-500'}`}
        />
      </div>
    </div>
  );
}
