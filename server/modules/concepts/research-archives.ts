import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
export function sourceKey(value: unknown) {
    if (!value)
        return '';
    try {
        const u = new URL(String(value));
        if (!['http:', 'https:'].includes(u.protocol))
            return '';
        u.hash = '';
        for (const k of [...u.searchParams.keys()])
            if (/^utm_|^fbclid$|^gclid$/i.test(k))
                u.searchParams.delete(k);
        u.searchParams.sort();
        return u.toString().replace(/\/$/, '');
    }
    catch {
        return '';
    }
}
// Only dated, completed public collector outputs have the approved item envelope.
// Browser profiles, run failures, debug captures and database backups are never inputs.
export async function archiveArticles(blocked: Set<string>, publishers: Set<string>, gaps: string[]) {
    const root = process.env.RESEARCH_ARCHIVE_DIR || join(process.cwd(), 'runtime');
    const rows: Record<string, unknown>[] = [];
    for (const folder of await readdir(root, { withFileTypes: true })) {
        if (!folder.isDirectory() || !folder.name.endsWith('-rpa'))
            continue;
        for (const name of (await readdir(join(root, folder.name))).sort()) {
            if (!/^\d{4}-\d{2}-\d{2}(?:_\d{4}-\d{2}-\d{2})?(?:-pagination)?\.json$/.test(name))
                continue;
            const file = join(root, folder.name, name);
            let record;
            try {
                record = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
            }
            catch {
                gaps.push('采集原稿不可读：' + folder.name + '/' + name);
                continue;
            }
            if (record.complete !== true || !Array.isArray(record.items))
                continue;
            const saved = (await stat(file)).mtime.toISOString();
            for (const item of record.items) {
                const url = sourceKey(item.link);
                if (!url || !publishers.has(item.sourceName) || !item.title || !item.summary || blocked.has(url) || blocked.has(item.rawFingerprint))
                    continue;
                const id = 'RAW-' + createHash('sha256').update(url).digest('hex');
                rows.push({ id, code: id, title: item.title, core_facts: item.summary, source_name: item.sourceName, source_url: item.link,
                    publish_date: item.publishDate, _created_at: saved, category_tags: item.categories, kind: 'raw', archive: folder.name + '/' + name });
            }
        }
    }
    return rows;
}
