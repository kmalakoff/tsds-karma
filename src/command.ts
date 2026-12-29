import spawn from 'cross-spawn-cb';
import getopts from 'getopts-compat';
import { link, unlink } from 'link-unlink';
import { bind } from 'node-version-call';
import path from 'path';
import Queue from 'queue-cb';
import resolveBin from 'resolve-bin-sync';
import type { CommandCallback, CommandOptions } from 'tsds-lib';
import { installPath } from 'tsds-lib';
import url from 'url';

const major = +process.versions.node.split('.')[0];
// `node -e`, `node -p` and stdin scripts define require and __filename as globals, so a typeof check alone
// sends the ESM build down the CJS branch there; only the CJS build has module-scoped bindings that differ from the globals.
const __dirname = path.dirname(typeof __filename !== 'undefined' && __filename !== global.__filename ? __filename : url.fileURLToPath(import.meta.url));
const dist = path.join(__dirname, '..');
const config = path.join(__dirname, 'assets', 'karma.conf.cjs');

function run(args: string[], options: CommandOptions, callback: CommandCallback) {
  const cwd: string = (options.cwd as string) || process.cwd();
  const opts = getopts(args, { alias: { 'dry-run': 'd' }, boolean: ['dry-run'] });

  if (opts['dry-run']) {
    console.log('Dry-run: would run browser tests with karma');
    return callback();
  }

  link(cwd, installPath(options), (err, restore) => {
    if (err) return callback(err);
    if (!restore) return callback(new Error('link did not return restore path'));

    try {
      const karmaBin = resolveBin('karma');
      const filteredArgs = args.filter((arg) => arg !== '--dry-run' && arg !== '-d');
      const tests = filteredArgs.length ? filteredArgs[0] : 'test/**/*.test.*';

      const queue = new Queue(1);
      queue.defer(spawn.bind(null, karmaBin, ['start', config, tests], options));
      queue.await((err) => unlink(restore, callback.bind(null, err)));
    } catch (err) {
      callback(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

type commandFunction = (args: string[], options: CommandOptions, callback: CommandCallback) => void;

const worker = (major >= 20 ? run : bind('>=20', path.join(dist, 'cjs', 'command.js'), { callbacks: true })) as commandFunction;

export default function karma(args: string[], options: CommandOptions, callback: CommandCallback): void {
  worker(args, options, callback);
}
