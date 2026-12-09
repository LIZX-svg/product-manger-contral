import {
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FileStorageService } from './file-storage.service';
import type { UploadFileResponse } from '@shared/api.interface';

interface UploadedFileDto {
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

@Controller('api/uploads')
@UseGuards(JwtAuthGuard)
export class FileStorageController {
  constructor(private readonly fileStorageService: FileStorageService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: UploadedFileDto,
  ): Promise<UploadFileResponse> {
    const result = await this.fileStorageService.uploadFile(file);
    return {
      filePath: result.filePath,
      downloadUrl: result.downloadUrl,
      size: result.size,
      name: result.name,
      type: result.type,
    };
  }
}
