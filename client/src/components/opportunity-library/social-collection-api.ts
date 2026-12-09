import { axiosForBackend } from '@/api/client';
import { queryOptions } from '@tanstack/react-query';

type PlatformState = { mode: 'accounts' | 'keywords'; id: string; name: string; profiles?: string[]; keywords: string[]; time: string; enabled: boolean; validated: boolean; message: string; loginWindowOpen: boolean; busy: boolean; lastSuccessAt?: string };
export type Job = {id:string; platform:string;status:string;message:string;startedAt:string;created:number;existing:number;keywordsDone:number};
type Snapshot = { platforms: PlatformState[]; jobs: Job[] };
export const socialCollectionQuery = queryOptions({
  queryKey: ['social-collection'],
  queryFn: async () => (await axiosForBackend.get<Snapshot>('/intelligence/social')).data,
});

export async function startSocialCollection(id: string) {
  return (await axiosForBackend.post<Job>(`/intelligence/social/${id}/collect`, {}, { timeout: 60000 })).data;
}
