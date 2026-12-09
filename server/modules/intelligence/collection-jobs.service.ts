import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { CollectionJob } from '@shared/api.interface';
import { CollectorService } from './collector.service';

@Injectable()
export class CollectionJobsService {
  private readonly logger = new Logger(CollectionJobsService.name);
  private readonly jobs = new Map<string, CollectionJob>();
  private activeId: string | null = null;

  constructor(private readonly collector: CollectorService) {}

  getActive(): CollectionJob | null {
    return this.activeId ? this.get(this.activeId) : null;
  }

  get(id: string): CollectionJob {
    const job = this.jobs.get(id);
    if (!job) throw new NotFoundException('本次运行记录已过期或服务已重启，请刷新检查记录。');
    return { ...job };
  }

  start(sourceIds?: string[], userId?: string, runType?: 'manual_selected' | 'daily_increment'): CollectionJob {
    const active = this.getActive();
    if (active) return active;
    const job: CollectionJob = {
      id: randomUUID(), status: 'running', startedAt: new Date().toISOString(),
      finishedAt: null, result: null, error: null,
    };
    this.jobs.set(job.id, job);
    this.activeId = job.id;
    void this.execute(job, sourceIds, userId, runType);
    return { ...job };
  }

  private async execute(job: CollectionJob, sourceIds?: string[], userId?: string, runType?: 'manual_selected' | 'daily_increment'): Promise<void> {
    try {
      job.result = await this.collector.runCollection(sourceIds, userId, runType);
      job.status = 'completed';
    } catch (error) {
      job.status = 'failed';
      job.error = error instanceof Error ? error.message : '采集检查失败，请重试。';
      this.logger.error(job.error);
    } finally {
      job.finishedAt = new Date().toISOString();
      this.activeId = null;
      while (this.jobs.size > 20) {
        const oldest = this.jobs.keys().next().value;
        if (!oldest || oldest === this.activeId) break;
        this.jobs.delete(oldest);
      }
    }
  }
}
