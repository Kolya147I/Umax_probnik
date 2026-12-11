/**
 * Модуль для анализа пропорций лица с использованием MediaPipe Face Landmarker.
 * Версия MediaPipe: 0.10.34
 */

import { FaceLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/vision_bundle.mjs";

export interface FaceMetrics {
  baseScore: number; // 0-80
  symmetryScore: number; // 0-30
  proportionsScore: number; // 0-30
  structureScore: number; // 0-20
  gender: 'male' | 'female';
  landmarks: any[];
  details: {
    symmetry: number; // 0-100%
    facialThirds: number; // 0-100%
    goldenRatio: number; // 0-100%
    fwhr: number; // ratio
    dimorphism: number; // 0-100%
  };
}

export class FaceAnalyzer {
  private faceLandmarker: any = null;

  /**
   * Инициализация анализатора и загрузка модели.
   */
  async initAnalyzer() {
    try {
      // Подавляем все методы консоли для максимально "тихого" запуска
      const originalConsole = { ...console };
      const silence = () => {};
      
      console.log = silence;
      console.info = silence;
      console.warn = silence;
      console.error = silence;
      console.debug = silence;

      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm"
        );

        this.faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "CPU" 
          },
          outputFaceBlendshapes: false,
          runningMode: "IMAGE",
          numFaces: 1,
          minFaceDetectionConfidence: 0.55,
          minFacePresenceConfidence: 0.55
        });
      } finally {
        // Восстанавливаем консоль
        Object.assign(console, originalConsole);
      }

      console.log("Face Landmarker engine ready.");
    } catch (error) {
      console.error("Error initializing Face Landmarker:", error);
      throw error;
    }
  }

  /**
   * Вычисление Евклидова расстояния между двумя 3D точками.
   */
  private calculateDistance(p1: any, p2: any): number {
    return Math.sqrt(
      Math.pow(p1.x - p2.x, 2) +
      Math.pow(p1.y - p2.y, 2) +
      Math.pow(p1.z - p2.z, 2)
    );
  }

  /**
   * СЛОЙ 1: Валидация ракурса (Head Pose Validation)
   * Использует устойчивую 2D-геометрию вместо шумящих Z-координат MediaPipe.
   */
  private validateHeadPose(landmarks: any[]): void {
    const left = landmarks[234];     // Левый край лица
    const right = landmarks[454];    // Правый край лица
    const chin = landmarks[152];     // Подбородок
    const noseTip = landmarks[1];    // Кончик носа
    const leftEye = landmarks[133];  // Внутренний угол левого глаза
    const rightEye = landmarks[362]; // Внутренний угол правого глаза

    // 1. Roll (наклон головы вбок к плечу)
    const eyeDx = rightEye.x - leftEye.x;
    const eyeDy = rightEye.y - leftEye.y;
    const rollAngle = Math.abs(Math.atan2(eyeDy, eyeDx) * (180 / Math.PI));
    if (rollAngle > 25) {
      throw new Error("Голова сильно наклонена вбок. Пожалуйста, держите голову ровно.");
    }

    // 2. Yaw (поворот головы влево-вправо)
    // Сравниваем расстояние от кончика носа до левой и правой границ лица
    const distToLeft = Math.abs(noseTip.x - left.x);
    const distToRight = Math.abs(right.x - noseTip.x);
    const maxDist = Math.max(distToLeft, distToRight);
    const minDist = Math.min(distToLeft, distToRight);
    const yawSymmetry = maxDist > 0 ? minDist / maxDist : 1;

    // В анфас симметрия > 0.6. Если лицо повернуто в пол-оборота (>35°), показатель падает ниже 0.40
    if (yawSymmetry < 0.40) {
      throw new Error("Голова повернута вбок. Пожалуйста, смотрите прямо в камеру (строго анфас).");
    }

    // 3. Pitch (наклон вверх-вниз)
    const eyeCenterY = (leftEye.y + rightEye.y) / 2;
    const upperHeight = noseTip.y - eyeCenterY; // Расстояние от глаз до носа
    const lowerHeight = chin.y - noseTip.y;     // Расстояние от носа до подбородка

    if (lowerHeight <= 0 || upperHeight <= 0) {
      throw new Error("Голова слишком сильно наклонена. Пожалуйста, смотрите прямо в камеру.");
    }

    const pitchRatio = upperHeight / lowerHeight;
    // Обычное соотношение ~ 0.35..0.9. Отклоняем только экстремальные задирания или опускания головы
    if (pitchRatio < 0.12 || pitchRatio > 1.40) {
      throw new Error("Голова наклонена слишком сильно вверх или вниз. Держите камеру на уровне глаз.");
    }
  }

  /**
   * Анализ математических пропорций лица.
   * @param imageElement HTMLImageElement, HTMLCanvasElement или ImageData
   * @param gender Пол для применения соответствующих стандартов
   */
  async analyzeFaceMath(imageElement: HTMLImageElement | HTMLCanvasElement | ImageData, gender: 'male' | 'female' = 'male'): Promise<FaceMetrics | null> {
    if (!this.faceLandmarker) {
      throw new Error("Analyzer not initialized. Call initAnalyzer() first.");
    }

    const results = this.faceLandmarker.detect(imageElement);

    if (!results || !results.faceLandmarks || results.faceLandmarks.length === 0) {
      console.warn("No face detected");
      return null;
    }

    const landmarks = results.faceLandmarks[0];

    // СЛОЙ 1: ВАЛИДАЦИЯ РАКУРСА
    this.validateHeadPose(landmarks);

    // СЛОЙ 2: ЧИСТАЯ МАТЕМАТИКА (База 0-80 баллов)
    
    // Функция для вычисления расстояния от точки до прямой (ось симметрии)
    const distanceToLine = (p: any, l1: any, l2: any) => {
      const numerator = Math.abs((l2.x - l1.x) * (l1.y - p.y) - (l1.x - p.x) * (l2.y - l1.y));
      const denominator = Math.sqrt(Math.pow(l2.x - l1.x, 2) + Math.pow(l2.y - l1.y, 2));
      return denominator === 0 ? 0 : numerator / denominator;
    };

    const chin = landmarks[152];
    const forehead = landmarks[10];

    // 1. Симметрия (Symmetry) - Максимум 30 баллов
    const leftEye = landmarks[33];
    const rightEye = landmarks[263];
    const leftCheek = landmarks[234];
    const rightCheek = landmarks[454];
    const leftJaw = landmarks[132];
    const rightJaw = landmarks[361];

    const getSym = (left: any, right: any) => {
      const dL = distanceToLine(left, forehead, chin);
      const dR = distanceToLine(right, forehead, chin);
      const maxD = Math.max(dL, dR);
      return maxD === 0 ? 1 : 1 - Math.abs(dL - dR) / maxD;
    };

    const symEye = getSym(leftEye, rightEye);
    const symCheek = getSym(leftCheek, rightCheek);
    const symJaw = getSym(leftJaw, rightJaw);
    
    const symmetryPercent = Math.max(0, (symEye + symCheek + symJaw) / 3);
    const symmetryScore = Math.round(symmetryPercent * 30);

    // 2. Пропорции (Proportions / Golden Ratio) - Максимум 30 баллов
    // Трети лица
    const upperThird = this.calculateDistance(forehead, landmarks[8]); // Лоб до переносицы
    const middleThird = this.calculateDistance(landmarks[8], landmarks[2]); // Переносица до кончика носа
    const lowerThird = this.calculateDistance(landmarks[2], chin); // Кончик носа до подбородка
    
    const avgThird = (upperThird + middleThird + lowerThird) / 3;
    const thirdsDev = avgThird === 0 ? 0 : (Math.abs(upperThird - avgThird) + Math.abs(middleThird - avgThird) + Math.abs(lowerThird - avgThird)) / (3 * avgThird);
    const thirdsPercent = Math.max(0, 1 - thirdsDev);

    // Золотое сечение (Глаза и рот)
    const interEyeDistance = this.calculateDistance(landmarks[133], landmarks[362]);
    const noseWidth = this.calculateDistance(landmarks[279], landmarks[49]);
    const mouthWidth = this.calculateDistance(landmarks[61], landmarks[291]);
    
    const eyeNoseRatio = interEyeDistance > 0 ? noseWidth / interEyeDistance : 1; // Идеал ~1.0
    const mouthNoseRatio = noseWidth > 0 ? mouthWidth / noseWidth : 1.618; // Идеал ~1.618
    
    const eyeNoseDev = Math.abs(eyeNoseRatio - 1.0) / 1.0;
    const mouthNoseDev = Math.abs(mouthNoseRatio - 1.618) / 1.618;
    const goldenRatioPercent = Math.max(0, 1 - (eyeNoseDev + mouthNoseDev) / 2);

    const proportionsPercent = (thirdsPercent + goldenRatioPercent) / 2;
    const proportionsScore = Math.round(proportionsPercent * 30);

    // 3. Структура (Structure) - Максимум 20 баллов
    // FWHR (Facial Width-to-Height Ratio)
    const faceWidth = this.calculateDistance(leftCheek, rightCheek);
    const upperFaceHeight = this.calculateDistance(landmarks[10], landmarks[2]); // Лоб до кончика носа
    const fwhr = upperFaceHeight > 0 ? faceWidth / upperFaceHeight : 1.8;
    const idealFwhr = gender === 'male' ? 1.95 : 1.75;
    const fwhrDev = Math.abs(fwhr - idealFwhr) / idealFwhr;
    const fwhrPercent = Math.max(0, 1 - fwhrDev);

    // Компактность средней трети (Midface ratio)
    const leftEyeCenter = landmarks[159];
    const rightEyeCenter = landmarks[386];
    const interpupillaryDistance = this.calculateDistance(leftEyeCenter, rightEyeCenter); 
    const midfaceHeight = this.calculateDistance(landmarks[8], landmarks[2]); // Глаза до носа
    const midfaceRatio = midfaceHeight > 0 ? interpupillaryDistance / midfaceHeight : 1.0;
    const midfaceDev = Math.abs(midfaceRatio - 1.0) / 1.0; // Идеал ~ 1.0
    const midfacePercent = Math.max(0, 1 - midfaceDev);

    // Половой диморфизм (Dimorphism) - Соотношение ширины челюсти к скулам
    const jawWidth = this.calculateDistance(leftJaw, rightJaw);
    const jawCheekRatio = faceWidth > 0 ? jawWidth / faceWidth : 0.8;
    const idealJawCheek = gender === 'male' ? 0.85 : 0.75;
    const dimorphismDev = Math.abs(jawCheekRatio - idealJawCheek) / idealJawCheek;
    const dimorphismPercent = Math.max(0, 1 - dimorphismDev);

    const structurePercent = (fwhrPercent + midfacePercent + dimorphismPercent) / 3;
    const structureScore = Math.round(structurePercent * 20);

    const baseScore = symmetryScore + proportionsScore + structureScore;

    return {
      baseScore,
      symmetryScore,
      proportionsScore,
      structureScore,
      gender,
      landmarks,
      details: {
        symmetry: Math.round(symmetryPercent * 100),
        facialThirds: Math.round(thirdsPercent * 100),
        goldenRatio: Math.round(goldenRatioPercent * 100),
        fwhr: Math.round(fwhr * 100) / 100,
        dimorphism: Math.round(dimorphismPercent * 100)
      }
    };
  }

  /**
   * Отрисовка точек на канвасе для визуального подтверждения.
   */
  drawLandmarks(canvas: HTMLCanvasElement, landmarks: any[]) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fb923c"; // orange-400

    landmarks.forEach((pt) => {
      const px = pt.x * canvas.width;
      const py = pt.y * canvas.height;
      ctx.beginPath();
      ctx.arc(px, py, 1, 0, 2 * Math.PI);
      ctx.fill();
    });
  }

  applyMoggedEffect(canvas: HTMLCanvasElement, landmarks: any[]) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Indices for outer eye corners
    const leftEyeOuter = landmarks[33];
    const rightEyeOuter = landmarks[263];

    const lx = leftEyeOuter.x * width;
    const ly = leftEyeOuter.y * height;
    const rx = rightEyeOuter.x * width;
    const ry = rightEyeOuter.y * height;

    const centerX = (lx + rx) / 2;
    const centerY = (ly + ry) / 2;

    const eyeDistance = Math.hypot(rx - lx, ry - ly);
    const boxWidth = eyeDistance * 1.6; // Scale to cover eyes
    const boxHeight = boxWidth * 0.25;

    const angle = Math.atan2(ry - ly, rx - lx);

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);

    // Draw black box
    ctx.fillStyle = 'black';
    ctx.fillRect(-boxWidth / 2, -boxHeight / 2, boxWidth, boxHeight);

    // Draw white text
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${boxHeight * 0.7}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MOGGED', 0, boxHeight * 0.05); // slight adjustment for vertical center

    ctx.restore();
  }
}
