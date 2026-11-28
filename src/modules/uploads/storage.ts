import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { config } from '../../config/index.js';
import { AppError } from '../../errors/app-error.js';

// Assignment 3 - Question 45: S3 Config
export function createStorage() {
  if (!config.S3_UPLOADS_ENABLED || !config.AWS_REGION || !config.AWS_S3_BUCKET) return undefined;
  return s3Storage(new S3Client({ region: config.AWS_REGION }), config.AWS_S3_BUCKET);
}

function httpStatus(error: unknown) {
  if (typeof error === 'object' && error && '$metadata' in error) {
    return (error.$metadata as { httpStatusCode?: number })?.httpStatusCode;
  }
}

async function storageCall<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (httpStatus(error) === 404) throw new AppError(404, 'Object not found');
    throw new AppError(502, 'Object storage request failed');
  }
}

// Assignment 3 - Question 46: S3 Tools
export function s3Storage(client: S3Client, bucket: string) {
  const location = (key: string) => ({ Bucket: bucket, Key: key });
  async function existingObject<T>(key: string, operation: () => Promise<T>) {
    try {
      return await operation();
    } catch (error) {
      // S3 may return 403 for an absent key with prefix-restricted ListBucket.
      if (httpStatus(error) === 403) {
        const listed = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: key, MaxKeys: 1 }));
        if (listed.Contents?.[0]?.Key !== key) throw new AppError(404, 'Object not found');
      }
      throw error;
    }
  }
  return {
    // Assignment 3 - Question 52: What Is lib-storage?
    // Assignment 3 - Question 53: Implement Upload Large Assets
    async upload(key: string, path: string, contentType: string, abortController: AbortController) {
      const Body = createReadStream(path, { signal: abortController.signal });
      try {
        await storageCall(async () => {
          // Cancel through the input stream so done() waits for multipart cleanup.
          await new Upload({
            client, params: { ...location(key), Body, ContentType: contentType },
            queueSize: 2, partSize: 5 * 1024 * 1024, leavePartsOnError: false,
          }).done();
          if (abortController.signal.aborted) {
            await client.send(new DeleteObjectCommand(location(key)));
            abortController.signal.throwIfAborted();
          }
        });
      } finally {
        Body.destroy();
      }
    },
    // Assignment 3 - Question 54: Get File
    get(key: string): Promise<{ stream: Readable; contentType?: string; length?: number }> {
      return storageCall(async () => {
        const result = await existingObject(key, () => client.send(new GetObjectCommand(location(key))));
        if (!(result.Body instanceof Readable)) throw new AppError(502, 'Object storage returned an invalid stream');
        return { stream: result.Body, contentType: result.ContentType, length: result.ContentLength };
      });
    },
    // Assignment 3 - Question 56: Delete Assets
    remove(key: string) {
      return storageCall(async () => {
        await existingObject(key, () => client.send(new HeadObjectCommand(location(key))));
        await client.send(new DeleteObjectCommand(location(key)));
      });
    },
    // Assignment 3 - Question 57: List Keys
    list(prefix: string, cursor?: string) {
      return storageCall(async () => {
        const result = await client.send(new ListObjectsV2Command({
          Bucket: bucket, Prefix: prefix, MaxKeys: 50, ContinuationToken: cursor,
        }));
        return { keys: (result.Contents ?? []).flatMap(item => item.Key ? [item.Key] : []), cursor: result.NextContinuationToken ?? null };
      });
    },
  };
}

export type ObjectStorage = ReturnType<typeof s3Storage>;
