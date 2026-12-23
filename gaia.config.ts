/** Settings of the mapping tools (@gaialabs/analysis): npm run audit, names, merge, blocks. */
import * as core from '@gaialabs/core';
import { defineProject } from '@gaialabs/analysis';

export default defineProject({
    core,
    defaultRegion: 'eu',
    regions: {
        eu: {
            db: 'eu',
            rom: { env: 'ROM_PATH', fallback: 'rebuilt/Terranigma (Europe).sfc' },
            load: async () => (await import('./src/index.ts')).db,
        },
        jp: {
            db: 'jp',
            rom: { env: 'ROM_PATH_JP', fallback: 'rebuilt/Tenchi Souzou (Japan).sfc' },
            load: async () => (await import('./src/index.ts')).jp,
        },
    },
});
