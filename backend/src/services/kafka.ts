/**
 * Kafka service for event streaming
 */

import { Kafka, Producer, Consumer, EachMessagePayload } from 'kafkajs';
import { logger } from '../utils/logger';

export enum KafkaTopics {
  TICKET_CREATED = 'ticket.created',
  TICKET_PREDICTED = 'ticket.predicted',
  TICKET_UPDATED = 'ticket.updated',
}

class KafkaService {
  private kafka: Kafka;
  private producer: Producer;
  private consumer: Consumer;
  private isConnected: boolean = false;

  constructor() {
    this.kafka = new Kafka({
      clientId: process.env.KAFKA_CLIENT_ID || 'bugsense-backend',
      brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
      retry: {
        retries: 5,
        initialRetryTime: 100,
        multiplier: 2,
      },
    });

    this.producer = this.kafka.producer();
    this.consumer = this.kafka.consumer({
      groupId: process.env.KAFKA_CONSUMER_GROUP || 'bugsense-consumers',
    });
  }

  public async connect(): Promise<void> {
    try {
      logger.info('Connecting to Kafka...');
      await this.producer.connect();
      await this.consumer.connect();
      this.isConnected = true;
      logger.info('Kafka connected successfully');
    } catch (error) {
      logger.error('Failed to connect to Kafka', error);
      throw error;
    }
  }

  public async disconnect(): Promise<void> {
    await this.producer.disconnect();
    await this.consumer.disconnect();
    this.isConnected = false;
    logger.info('Kafka disconnected');
  }

  public async publishEvent(topic: KafkaTopics, key: string, value: any): Promise<void> {
    if (!this.isConnected) {
      throw new Error('Kafka not connected');
    }

    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key,
            value: JSON.stringify(value),
            timestamp: Date.now().toString(),
          },
        ],
      });

      logger.debug('Kafka event published', { topic, key });
    } catch (error) {
      logger.error('Failed to publish Kafka event', { topic, key, error });
      throw error;
    }
  }

  public async subscribe(
    topics: KafkaTopics[],
    handler: (payload: EachMessagePayload) => Promise<void>
  ): Promise<void> {
    if (!this.isConnected) {
      throw new Error('Kafka not connected');
    }

    try {
      for (const topic of topics) {
        await this.consumer.subscribe({ topic, fromBeginning: false });
      }

      await this.consumer.run({
        eachMessage: async (payload) => {
          logger.debug('Kafka message received', {
            topic: payload.topic,
            partition: payload.partition,
            offset: payload.message.offset,
          });

          try {
            await handler(payload);
          } catch (error) {
            logger.error('Kafka message handler error', {
              topic: payload.topic,
              error,
            });
          }
        },
      });

      logger.info('Kafka subscription active', { topics });
    } catch (error) {
      logger.error('Failed to subscribe to Kafka topics', { topics, error });
      throw error;
    }
  }

  public isKafkaConnected(): boolean {
    return this.isConnected;
  }
}

export const kafkaService = new KafkaService();
