const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const test = require('node:test');

const ROOT_DIR = path.join(__dirname, '..');
const SERVER_PATH = path.join(ROOT_DIR, 'server.js');
const INDEX_PATH = path.join(ROOT_DIR, 'public', 'index.html');
const APP_PATH = path.join(ROOT_DIR, 'public', 'app.js');
const STYLES_PATH = path.join(ROOT_DIR, 'public', 'styles.css');

const REQUIRED_NAME = 'micah';
const REQUIRED_EMAIL = 'micah@bobicah.xyz';
const REQUIRED_SECTIONS = ['about', 'technical', 'creative', 'childcare & education'];

function getAvailablePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();

    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

function waitForServer(port, child) {
  const deadline = Date.now() + 5000;

  return new Promise((resolve, reject) => {
    let settled = false;

    const fail = (error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    child.once('exit', (code, signal) => {
      fail(new Error(`server exited before accepting requests: code=${code} signal=${signal}`));
    });

    const check = () => {
      const req = http.request(
        {
          host: '127.0.0.1',
          method: 'HEAD',
          path: '/api/profile',
          port,
          timeout: 250,
        },
        (res) => {
          res.resume();
          if (!settled) {
            settled = true;
            resolve();
          }
        },
      );

      req.once('error', () => {
        if (Date.now() > deadline) {
          fail(new Error('server did not start within 5 seconds'));
          return;
        }

        setTimeout(check, 50);
      });

      req.once('timeout', () => req.destroy());
      req.end();
    };

    check();
  });
}

function requestJson(port, pathname) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        method: 'GET',
        path: pathname,
        port,
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            resolve({
              body: JSON.parse(body),
              headers: res.headers,
              statusCode: res.statusCode,
            });
          } catch (error) {
            reject(error);
          }
        });
      },
    );

    req.once('error', reject);
    req.end();
  });
}

test('server.js starts without syntax or import errors', async (t) => {
  const port = await getAvailablePort();
  const env = { ...process.env, PORT: String(port) };

  const child = spawn(process.execPath, [SERVER_PATH], {
    cwd: ROOT_DIR,
    env,
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  t.after(() => {
    if (!child.killed) {
      child.kill();
    }
  });

  await waitForServer(port, child);
});

test('/api/profile returns the expected professional profile', async (t) => {
  const port = await getAvailablePort();
  const env = { ...process.env, PORT: String(port) };
  delete env.PROFILE_NAME;
  delete env.PROFILE_EMAIL;

  const child = spawn(process.execPath, [SERVER_PATH], {
    cwd: ROOT_DIR,
    env,
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  t.after(() => {
    if (!child.killed) {
      child.kill();
    }
  });

  await waitForServer(port, child);

  const response = await requestJson(port, '/api/profile');

  assert.equal(response.statusCode, 200);
  assert.match(response.headers['content-type'], /^application\/json\b/);
  assert.equal(response.body.name, REQUIRED_NAME);
  assert.equal(response.body.email, REQUIRED_EMAIL);
  assert.deepEqual(response.body.sectionLabels, REQUIRED_SECTIONS);
});

test('static home page contains the required identity and navigation labels', async () => {
  const html = await fs.readFile(INDEX_PATH, 'utf8');
  const text = html.replace(/&amp;/g, '&').toLowerCase();

  assert.match(text, new RegExp(REQUIRED_NAME));
  assert.match(text, new RegExp(REQUIRED_EMAIL));
  assert.doesNotMatch(text, /micahgentry99@gmail\.com/);

  for (const label of ['home', ...REQUIRED_SECTIONS]) {
    assert.match(text, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('static pages include resume-derived section content', async () => {
  const html = await fs.readFile(INDEX_PATH, 'utf8');
  const text = html.replace(/&amp;/g, '&').toLowerCase();

  for (const phrase of [
    'hot cool funny smart',
    'minor in philosophy',
    'advanced mathematical logic',
    'programming languages & tools',
    'python, c / c++, javascript, java, sql',
    'openai codex',
    'github.com/godelsdreamhouse',
    'cool-red-pointer-glitter-ae5b2f8e-32.css',
    'watchtower, a virtual schedule advisor for hunter college undergraduates',
    'https://github.com/belovedemperor/watchtower',
    'computer science, political science, and mathematics students',
    'used rc2',
    'independent study in hoare logic, with professor subash shankar',
    'formal methods for quantum algorithms',
    'formal methods course projects',
    'kenken puzzle #54555',
    'knights and knaves puzzle #174',
    'https://philosophy.hku.hk/think/logic/knights.php',
    'cuny hunter college',
    'substack.com/@micahbobicah',
    'phaze',
    'private tutor',
    'camp kip',
    'city year americorps',
  ]) {
    assert.match(text, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('css centers the home identity and left navigation', async () => {
  const css = await fs.readFile(STYLES_PATH, 'utf8');

  assert.match(css, /\.nav\s*{[^}]*justify-content:\s*center;/s);
  assert.match(css, /#home\.view\.is-visible\s*{[^}]*align-items:\s*center;/s);
  assert.match(css, /#home\.view\.is-visible\s*{[^}]*justify-content:\s*center;/s);
  assert.match(css, /#home\.view\.is-visible\s*{[^}]*text-align:\s*center;/s);
});

test('css applies a non-blocking page grain overlay', async () => {
  const css = await fs.readFile(STYLES_PATH, 'utf8');

  assert.match(css, /body::before\s*{[^}]*position:\s*fixed;/s);
  assert.match(css, /body::before\s*{[^}]*pointer-events:\s*none;/s);
  assert.match(css, /body::before\s*{[^}]*opacity:\s*0\.07;/s);
  assert.match(css, /body::before\s*{[^}]*background-image:/s);
  assert.match(css, /background-size:\s*120px 120px,/);
  assert.match(css, /framerusercontent\.com\/images\/kelEr6s1qyt801dQcO45jKcaNkk\.gif/);
  assert.match(css, /body::before\s*{[^}]*animation:\s*active-grain/s);
  assert.match(css, /\[data-visit-overlay="ants"\]\s+body::before\s*{[^}]*display:\s*none;/s);
  assert.match(css, /@keyframes\s+active-grain/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test('app rotates grain and ant cursor by refresh visits', async () => {
  const js = await fs.readFile(APP_PATH, 'utf8');

  assert.match(js, /var visitOverlays = \["grain", "ants"\];/);
  assert.match(js, /visitCount % visitOverlays\.length/);
  assert.match(js, /setAttribute\("data-visit-overlay", overlay\)/);
  assert.match(js, /localStorage\.setItem\("visit-count", String\(count\)\)/);
  assert.match(js, /if \(overlay === "ants"\)/);
  assert.match(js, /function antsCursor\(options\)/);
  assert.match(js, /document\.createElement\("canvas"\)/);
  assert.match(js, /color:\s*"#db4437"/);
  assert.match(js, /pointerEvents = "none"/);
  assert.match(js, /prefers-reduced-motion: reduce/);
});

test('css keeps the shell stable while content scrolls', async () => {
  const css = await fs.readFile(STYLES_PATH, 'utf8');

  assert.match(css, /\.shell\s*{[^}]*height:\s*100vh;/s);
  assert.match(css, /\.shell\s*{[^}]*overflow:\s*hidden;/s);
  assert.match(css, /\.terminal\s*{[^}]*height:\s*100vh;/s);
  assert.match(css, /\.terminal\s*{[^}]*overflow-y:\s*auto;/s);
});

test('css keeps navigation minimal', async () => {
  const css = await fs.readFile(STYLES_PATH, 'utf8');

  assert.doesNotMatch(css, /\.nav-link::before\s*{/);
  assert.doesNotMatch(css, /\.nav\s*{[^}]*border-right:/s);
});

test('css uses red text colors', async () => {
  const css = await fs.readFile(STYLES_PATH, 'utf8');

  assert.match(css, /--text:\s*#db4437;/);
  assert.match(css, /--muted:\s*#9f2f27;/);
  assert.match(css, /--active:\s*#f05a4c;/);
  assert.match(css, /--focus:\s*#ff8a7f;/);
});

test('css uses IBM Plex Mono with heavier headings', async () => {
  const css = await fs.readFile(STYLES_PATH, 'utf8');

  assert.match(css, /IBM\+Plex\+Mono:wght@400;500;600/);
  assert.match(css, /font-family:\s*"IBM Plex Mono", "Courier New", Courier, monospace;/);
  assert.match(css, /h1\s*{[^}]*font-weight:\s*600;/s);
  assert.match(css, /h2\s*{[^}]*font-weight:\s*500;/s);
});

test('css keeps page text smaller than navigation with softened headings', async () => {
  const css = await fs.readFile(STYLES_PATH, 'utf8');

  assert.match(css, /body\s*{[^}]*font-size:\s*16px;/s);
  assert.match(css, /\.terminal\s*{[^}]*font-size:\s*14px;/s);
  assert.match(css, /h1\s*{[^}]*font-size:\s*18px;/s);
  assert.match(css, /h1\s*{[^}]*opacity:\s*0\.86;/s);
  assert.match(css, /h2\s*{[^}]*font-size:\s*15px;/s);
  assert.match(css, /h2\s*{[^}]*opacity:\s*0\.82;/s);
});
