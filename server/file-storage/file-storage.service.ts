import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type { UploadFileResponse } from '@shared/api.interface';

interface UploadedFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer?: Buffer;
  path?: string;
  filename?: string;
  destination?: string;
}

const DEFAULT_UPLOAD_DIR = './uploads';

@Injectable()
export class FileStorageService {
  private readonly logger = new Logger(FileStorageService.name);
  private readonly uploadDir: string;

  constructor(private readonly configService: ConfigService) {
    this.uploadDir =
      this.configService.get<string>('UPLOAD_DIR') || DEFAULT_UPLOAD_DIR;
    this.ensureUploadDir();
  }

  private ensureUploadDir(): void {
    try {
      if (!fs.existsSync(this.uploadDir)) {
        fs.mkdirSync(this.uploadDir, { recursive: true });
        this.logger.log(`Upload directory created: ${this.uploadDir}`);
      }
    } catch (err) {
      this.logger.error('Failed to create upload directory', err);
      throw err;
    }
  }

  /**
   * Save an uploaded file to disk and return metadata.
   */
  async uploadFile(
    file: UploadedFile,
  ): Promise<UploadFileResponse & { size: number; mimeType: string }> {
    if (!file) {
      throw new BadRequestException('未找到上传文件');
    }

    const ext: string = path.extname(file.originalname).toLowerCase();
    const filename: string = `${uuidv4()}${ext}`;
    const filePath: string = filename;
    const absolutePath: string = this.getFilePath(filename);

    try {
      fs.writeFileSync(absolutePath, file.buffer ?? Buffer.from(''));
    } catch (err) {
      this.logger.error('Failed to save uploaded file', err);
      throw err;
    }

    const downloadUrl: string = `/uploads/${filePath}`;

    return {
      filePath,
      downloadUrl,
      size: file.size,
      name: file.originalname,
      type: file.mimetype,
      mimeType: file.mimetype,
    };
  }

  /**
   * Get the absolute local path for a stored file.
   */
  getFilePath(filePath: string): string {
    // Prevent path traversal
    const safePath: string = path.normalize(filePath).replace(/^(\.\.(\/|\\|$))+/, '');
    return path.resolve(this.uploadDir, safePath);
  }

  /**
   * Delete a stored file by its relative path.
   */
  async deleteFile(filePath: string): Promise<void> {
    const absolutePath: string = this.getFilePath(filePath);
    try {
      if (fs.existsSync(absolutePath)) {
        fs.unlinkSync(absolutePath);
      }
    } catch (err) {
      this.logger.error(`Failed to delete file: ${filePath}`, err);
      throw err;
    }
  }

  getUploadDir(): string {
    return this.uploadDir;
  }
}
