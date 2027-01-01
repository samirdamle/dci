import { defineConfig, type Options } from 'tsup';
import { defineLibConfig } from '../../tsup.shared.ts';

const base = (options: Options) => defineLibConfig(options) as Options;

export default defineConfig([
  base({ entry: ['src/index.ts'] }),
  base({
    entry: { react: 'src/react/index.tsx' },
    banner: { js: '"use client";' },
    treeshake: false,
    external: ['react'],
  }),
]);
