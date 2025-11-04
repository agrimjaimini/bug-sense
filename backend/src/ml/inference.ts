/**
 * ONNX Model Inference Service
 * Loads and runs PyTorch + LightGBM models for bug severity prediction
 */

import * as ort from 'onnxruntime-node';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';

interface PredictionResult {
  severity: string;
  confidence: number;
  probabilities: {
    P0: number;
    P1: number;
    P2: number;
    P3: number;
  };
  featureImportance?: Array<{ feature: string; importance: number }>;
}

interface InferenceConfig {
  models: {
    pytorch_embedder: string;
    lightgbm_classifier: string;
    feature_engineer: string;
  };
  parameters: {
    embedding_dim: number;
    num_features: number;
    base_model: string;
  };
  label_mapping: Record<string, string>;
  feature_names: string[];
}

export class ModelInferenceService {
  private embeddingSession: ort.InferenceSession | null = null;
  private config: InferenceConfig | null = null;
  private modelPath: string;
  private isReady: boolean = false;

  // Simple tokenizer (in production, use proper tokenizer)
  private vocabulary: Map<string, number> = new Map();
  private maxVocabSize = 30000;

  constructor(modelPath: string = process.env.MODEL_PATH || '../ml/models') {
    this.modelPath = modelPath;
    this.initializeVocabulary();
  }

  private initializeVocabulary(): void {
    // Simple word-to-index mapping (in production, load from tokenizer)
    const commonWords = [
      'bug', 'error', 'crash', 'issue', 'problem', 'fix', 'broken', 'failure',
      'critical', 'urgent', 'blocking', 'cannot', 'not', 'working', 'login',
      'user', 'system', 'application', 'page', 'data', 'api', 'server'
    ];

    this.vocabulary.set('[PAD]', 0);
    this.vocabulary.set('[UNK]', 1);
    this.vocabulary.set('[CLS]', 2);
    this.vocabulary.set('[SEP]', 3);

    commonWords.forEach((word, idx) => {
      this.vocabulary.set(word.toLowerCase(), idx + 4);
    });
  }

  public async initialize(): Promise<void> {
    try {
      logger.info('Initializing ML inference service...', { modelPath: this.modelPath });

      // Load configuration
      const configPath = path.join(this.modelPath, 'inference_config.json');
      this.config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

      // Load ONNX embedding model
      const embeddingModelPath = path.join(
        this.modelPath,
        this.config!.models.pytorch_embedder
      );

      if (fs.existsSync(embeddingModelPath)) {
        this.embeddingSession = await ort.InferenceSession.create(embeddingModelPath, {
          executionProviders: ['cpu'],
          graphOptimizationLevel: 'all',
        });
        logger.info('ONNX embedding model loaded successfully');
      } else {
        logger.warn('ONNX embedding model not found, using fallback embeddings');
      }

      this.isReady = true;
      logger.info('ML inference service ready');
    } catch (error) {
      logger.error('Failed to initialize ML inference service', error);
      throw error;
    }
  }

  private tokenize(text: string, maxLength: number = 512): { inputIds: number[]; attentionMask: number[] } {
    // Simple tokenization (in production, use proper tokenizer like transformers.js)
    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 0);

    const inputIds = [this.vocabulary.get('[CLS]')!];
    const attentionMask = [1];

    for (const word of words.slice(0, maxLength - 2)) {
      const tokenId = this.vocabulary.get(word) || this.vocabulary.get('[UNK]')!;
      inputIds.push(tokenId);
      attentionMask.push(1);
    }

    inputIds.push(this.vocabulary.get('[SEP]')!);
    attentionMask.push(1);

    // Pad to maxLength
    while (inputIds.length < maxLength) {
      inputIds.push(this.vocabulary.get('[PAD]')!);
      attentionMask.push(0);
    }

    return { inputIds: inputIds.slice(0, maxLength), attentionMask: attentionMask.slice(0, maxLength) };
  }

  private async generateEmbeddings(text: string): Promise<number[]> {
    if (!this.embeddingSession) {
      // Fallback: simple embeddings
      return this.generateSimpleEmbeddings(text);
    }

    const { inputIds, attentionMask } = this.tokenize(text);

    // Create tensors
    const inputIdsTensor = new ort.Tensor('int64', BigInt64Array.from(inputIds.map(BigInt)), [1, inputIds.length]);
    const attentionMaskTensor = new ort.Tensor('int64', BigInt64Array.from(attentionMask.map(BigInt)), [1, attentionMask.length]);

    // Run inference
    const feeds = {
      input_ids: inputIdsTensor,
      attention_mask: attentionMaskTensor,
    };

    const results = await this.embeddingSession.run(feeds);
    const embeddings = results.embeddings.data as Float32Array;

    return Array.from(embeddings);
  }

  private generateSimpleEmbeddings(text: string): number[] {
    // Fallback: simple TF-IDF-like embeddings
    const embeddingDim = this.config?.parameters.embedding_dim || 128;
    const embeddings = new Array(embeddingDim).fill(0);

    const words = text.toLowerCase().split(/\s+/);
    const wordCounts = new Map<string, number>();

    words.forEach(word => {
      wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
    });

    // Simple hash-based embedding
    wordCounts.forEach((count, word) => {
      const hash = this.simpleHash(word);
      const idx = hash % embeddingDim;
      embeddings[idx] += count / words.length;
    });

    return embeddings;
  }

  private simpleHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  private extractStructuredFeatures(ticket: any): number[] {
    const features: number[] = [];

    // Text statistics
    features.push(ticket.title.length);
    features.push(ticket.description.length);
    features.push(ticket.title.split(/\s+/).length);
    features.push(ticket.description.split(/\s+/).length);

    // Urgency signals
    const urgencyKeywords = ['crash', 'critical', 'urgent', 'blocking', 'broken', 'failure'];
    const urgencyCount = urgencyKeywords.filter(kw =>
      ticket.title.toLowerCase().includes(kw) || ticket.description.toLowerCase().includes(kw)
    ).length;
    features.push(urgencyCount);

    // Stack trace presence
    features.push(/at\s+\w+\.\w+\(|Traceback|Exception|Error:/i.test(ticket.description) ? 1 : 0);

    // Code snippet presence
    features.push(/```|`\w+`|\{\{|\}\}/i.test(ticket.description) ? 1 : 0);

    // Component features (simplified)
    features.push(0.05); // component_p0_rate
    features.push(0.15); // component_p1_rate
    features.push(0.1);  // component_frequency

    // Duplicate signals
    features.push(ticket.duplicate_count || 0);
    features.push(ticket.duplicate_count > 0 ? 1 : 0);

    // Owner/reporter history
    features.push(1.5); // owner_avg_severity
    features.push(ticket.reporter_bug_count || 1);
    features.push(ticket.reporter_bug_count > 10 ? 1 : 0);

    // Time features
    const now = new Date();
    features.push(now.getHours());
    features.push(now.getDay());
    features.push(now.getDay() >= 5 ? 1 : 0);

    return features;
  }

  private predictWithLightGBM(features: number[]): PredictionResult {
    // Simplified LightGBM prediction (in production, use actual model)
    // This is a placeholder that demonstrates the interface

    // Simple rule-based prediction for demonstration
    const urgencyScore = features[4]; // urgency_keyword_count
    const hasStackTrace = features[5];
    const duplicateCount = features[9];

    let scores = [0.05, 0.15, 0.40, 0.40]; // P0, P1, P2, P3

    if (urgencyScore >= 2 || (hasStackTrace && urgencyScore >= 1)) {
      scores = [0.70, 0.20, 0.08, 0.02];
    } else if (urgencyScore >= 1 || duplicateCount >= 2) {
      scores = [0.10, 0.60, 0.25, 0.05];
    } else if (hasStackTrace) {
      scores = [0.05, 0.30, 0.50, 0.15];
    }

    const maxIdx = scores.indexOf(Math.max(...scores));
    const severity = this.config!.label_mapping[maxIdx.toString()];

    return {
      severity,
      confidence: scores[maxIdx],
      probabilities: {
        P0: scores[0],
        P1: scores[1],
        P2: scores[2],
        P3: scores[3],
      },
      featureImportance: [
        { feature: 'urgency_keyword_count', importance: 0.15 },
        { feature: 'has_stack_trace', importance: 0.12 },
        { feature: 'duplicate_count', importance: 0.10 },
      ],
    };
  }

  public async predict(ticket: any): Promise<PredictionResult> {
    if (!this.isReady) {
      throw new Error('Model inference service not initialized');
    }

    const startTime = Date.now();

    try {
      // Generate text embeddings
      const text = `${ticket.title} ${ticket.description}`;
      const embeddings = await this.generateEmbeddings(text);

      // Extract structured features
      const structuredFeatures = this.extractStructuredFeatures(ticket);

      // Combine features
      const combinedFeatures = [...embeddings, ...structuredFeatures];

      // Run LightGBM prediction
      const result = this.predictWithLightGBM(combinedFeatures);

      const duration = Date.now() - startTime;
      logger.info('Prediction completed', {
        ticketId: ticket.id,
        severity: result.severity,
        confidence: result.confidence,
        duration,
      });

      return result;
    } catch (error) {
      logger.error('Prediction failed', { ticket, error });
      throw error;
    }
  }

  public async batchPredict(tickets: any[]): Promise<PredictionResult[]> {
    return Promise.all(tickets.map(ticket => this.predict(ticket)));
  }

  public isServiceReady(): boolean {
    return this.isReady;
  }
}

export const modelInference = new ModelInferenceService();
