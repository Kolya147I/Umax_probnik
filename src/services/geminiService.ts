import { GoogleGenAI, Type } from "@google/genai";

export interface FaceAnalysisData {
  baseScore: number;
  symmetryScore: number;
  proportionsScore: number;
  structureScore: number;
  gender: 'male' | 'female';
  details: {
    symmetry: number;
    facialThirds: number;
    goldenRatio: number;
    fwhr: number;
    dimorphism: number;
  };
}

export interface GeminiResult {
  finalScore: number;
  analysis: string;
}

export async function getGeminiAnalysis(data: FaceAnalysisData, imageBase64?: string): Promise<GeminiResult> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  
  const genderRu = data.gender === 'male' ? 'мужчины' : 'женщины';
  const genderStandards = data.gender === 'male' 
    ? 'Мужские стандарты: массивная челюсть (FWHR ~1.9-2.0), выраженные надбровные дуги, компактная средняя треть лица, Hunter Eyes.'
    : 'Женские стандарты: V-образная или сердцевидная форма лица (FWHR ~1.7-1.8), более мягкая челюсть, пухлые губы, Feline Eyes (миндалевидные).';

  const prompt = `
    System Instruction: The Umax Aesthetics Engine v2.0 (Layer 3: AI Interpretation)
    Role: Ты — экспертный ИИ-эстетист и дерматолог. Твоя задача — дополнить строгую математическую оценку лица визуальным анализом.
    
    ЦЕЛЕВОЙ ПОЛ: ${genderRu.toUpperCase()}
    ${genderStandards}
    
    АРХИТЕКТУРА ОЦЕНКИ (1-100 баллов):
    Слой 2 (Математика) уже вычислил базовый балл от 0 до 80 на основе пропорций костного каркаса. Твоя задача — Слой 3.
    Ты можешь добавить или отнять от 0 до 20 баллов к базовому баллу, оценивая детали, которые не видит математика.

    ЧТО ТЫ ОЦЕНИВАЕШЬ (Бонусы и Штрафы):
    1. Качество кожи (Skin Quality):
       - Чистая, сияющая кожа, ровный тон: +2 до +5 баллов.
       - Акне, сильные покраснения, неровная текстура: -2 до -5 баллов.
    2. Выраженность скул (Cheekbone Definition):
       - Рельефные скулы, эффект "hollow cheeks": +2 до +5 баллов.
       - Отсутствие рельефа, "bloated face": -2 до -5 баллов.
    3. Глаза и Брови (Ocular Region):
       - Густые брови, Hunter Eyes (положительный наклон): +2 до +5 баллов.
       - Редкие брови, синяки под глазами, "грустный" взгляд: -2 до -5 баллов.
    4. Линия челюсти (Jawline Definition):
       - Четкий контур, выраженный угол (Gonial Angle): +2 до +5 баллов.
       - Скошенный подбородок, второй подбородок: -2 до -5 баллов.

    ПРАВИЛА:
    - ТЫ НЕ ИЗМЕНЯЕШЬ БАЗОВЫЙ БАЛЛ. Ты только прибавляешь или вычитаешь баллы из него.
    - Максимальный итоговый балл не может превышать 100.
    - Минимальный итоговый балл не может быть меньше 1.
    
    Raw Math Data (Layer 2):
    - Target Gender: ${data.gender.toUpperCase()}
    - Base Math Score: ${data.baseScore} / 80
    - Symmetry Score: ${data.symmetryScore} / 30 (${data.details.symmetry}%)
    - Proportions Score: ${data.proportionsScore} / 30 (Thirds: ${data.details.facialThirds}%, Golden Ratio: ${data.details.goldenRatio}%)
    - Structure Score: ${data.structureScore} / 20 (FWHR: ${data.details.fwhr}, Dimorphism: ${data.details.dimorphism}%)
    
    Return the result in JSON format with the following fields:
    - finalScore: (number) The final score (Base Math Score + Your Adjustments), max 100.
    - analysis: (string) Your detailed analysis in Russian using Markdown. MUST include a "Прозрачный чек" (Receipt) at the end showing exactly how the final score was calculated (e.g., "База: 68, Кожа: +3, Скулы: +2, Итог: 73").
  `;

  const contentParts: any[] = [prompt];

  if (imageBase64 && imageBase64.startsWith('data:image')) {
    const mimeType = imageBase64.substring(imageBase64.indexOf(':') + 1, imageBase64.indexOf(';'));
    const base64Data = imageBase64.substring(imageBase64.indexOf(',') + 1);
    contentParts.push({
      inlineData: {
        data: base64Data,
        mimeType: mimeType
      }
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: contentParts,
      config: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            finalScore: { type: Type.NUMBER },
            analysis: { type: Type.STRING }
          },
          required: ["finalScore", "analysis"]
        }
      }
    });
    
    const result = JSON.parse(response.text);
    return {
      finalScore: result.finalScore || data.baseScore,
      analysis: result.analysis || "Не удалось получить детальный разбор."
    };
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    return {
      finalScore: data.baseScore,
      analysis: "Извините, не удалось получить AI-анализ в данный момент. Пожалуйста, попробуйте позже."
    };
  }
}
