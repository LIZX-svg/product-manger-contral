import { axiosForBackend } from '@/api/client';
import { logger } from '@/utils/logger';

export interface UploadResult {
  filePath: string;
  downloadUrl: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
}

export async function uploadFile(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UploadResult> {
  const formData = new FormData();
  formData.append('file', file);

  logger.info('上传文件', { fileName: file.name, fileSize: file.size });

  const { data } = await axiosForBackend.post<UploadResult>('/uploads', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      if (progressEvent.total && onProgress) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(percent);
      }
    },
  });

  return data;
}

export async function uploadFiles(
  files: File[],
  onProgress?: (index: number, percent: number) => void,
): Promise<UploadResult[]> {
  const results: UploadResult[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const result = await uploadFile(files[i], (p) => onProgress?.(i, p));
    results.push(result);
  }
  return results;
}

export default uploadFile;
