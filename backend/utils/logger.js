const levels = { error: 0, warn: 1, info: 2, debug: 3 };
const currentLevel =
  process.env.NODE_ENV === 'test'
    ? 'error'
    : process.env.NODE_ENV === 'production'
      ? 'info'
      : 'debug';

function format(level, args) {
  const ts = new Date().toISOString();
  return [`[${ts}] [${level.toUpperCase()}]`, ...args];
}

const logger = {
  error: (...args) => {
    if (levels.error <= levels[currentLevel]) console.error(...format('error', args));
  },
  warn: (...args) => {
    if (levels.warn <= levels[currentLevel]) console.warn(...format('warn', args));
  },
  info: (...args) => {
    if (levels.info <= levels[currentLevel]) console.log(...format('info', args));
  },
  debug: (...args) => {
    if (levels.debug <= levels[currentLevel]) console.log(...format('debug', args));
  },
};

module.exports = logger;
