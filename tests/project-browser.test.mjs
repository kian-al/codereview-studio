// Browser integration only. Exercises production React and a real .NET process.
// Replaces the platform dialog and Tauri transport. Native CI covers the Rust boundary.
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { mkdtempSync, mkdirSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

for (const legacy of [null, 'NODE', 'DOTNET']) {
test(legacy ? 'restore closed WAL import in Projects: ' + legacy :
  'cancel, import and restore in a fresh browser context and sidecar', {timeout: 120000}, async t => {
  const temp = realpathSync.native(mkdtempSync(join(tmpdir(), 'crs-project-')));
  t.after(() => rmSync(temp, {recursive:true, force:true, maxRetries:3}));
  const repo = join(temp, 'Project Fixture');
  mkdirSync(repo);
  const git = (...args) => execFileSync('git', args, {cwd:repo, encoding:'utf8'}).trim();
  git('init','-q','-b','main');
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false',
    'commit','--allow-empty','-m','Initial');
  const sha = git('rev-parse','HEAD');
  git('branch','review/local');
  const profile = legacy ? join(temp, 'profile') : temp;
  if (legacy) {
    const source = join(temp, 'closed.sqlite');
    execFileSync(process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'),
      ['-c', `
import sys, runpy, sqlite3
from pathlib import Path
from contextlib import closing
_, host, source, repo, schema = sys.argv
sys.argv = ['tests/legacy_import.py', host]
fixtures = runpy.run_path(sys.argv[0])
case = fixtures['OfflineImport']()
case.source, case.repo = Path(source), Path(repo)
case.seed(fixtures[schema])
with closing(sqlite3.connect(source)) as db:
    if db.execute("PRAGMA journal_mode=WAL").fetchone() != ('wal',):
        raise RuntimeError("Fixture WAL unavailable")
`, process.env.CRS_HOST, source, repo, legacy]);
    execFileSync(process.env.CRS_HOST, ['--import-legacy',source,'--data-dir',profile], {stdio:'pipe'});
  }
  const server = await preview({preview:{host:'127.0.0.1', port:0}});
  let browser;
  t.after(async () => { await browser?.close(); await server.close(); });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH});

  let projectId;
  for (const launch of [1,2]) {
    const child = spawn(process.env.CRS_HOST, ['--data-dir', profile], {stdio:['pipe','pipe','ignore']});
    const exit = once(child, 'exit');
    const deadline = setTimeout(() => child.kill(), 45000);
    try {
      const pending = new Map();
      child.once('exit', () => { for (const reject of pending.values()) reject(true); });
      let next = 0;
      createInterface({input:child.stdout}).on('line', line => {
        const {id,result,error} = JSON.parse(line);
        pending.get(id)(error,result);
        pending.delete(id);
      });
      const rpc = (method,params={}) => new Promise((resolve,reject) => {
        const id = ++next;
        pending.set(id,(error,result) => error ? reject(new Error('RPC rejected ' + method)) : resolve(result));
        child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
      });
      await rpc('system.initialize',{protocolVersion:'1.0',clientVersion:'browser',maxFrameBytes:65536});
      const page = await browser.newPage();
      page.setDefaultTimeout(8000);
      let picks=0, revoked=0;
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.origin === origin && url.pathname !== '/api/rpc' ? route.continue() : route.abort();
      });
      await page.exposeFunction('invokeBridge', async (command,args) => {
        if (command==='rpc_call') return rpc(args.method,args.params);
        if (command==='verification_ready') return;
        if (command==='discard_repository_selection') { revoked++; return; }
        if (command==='pick_repository_folder') return ++picks===1 ? null : repo;
        throw new Error('Unexpected command');
      });
      await page.addInitScript(() => { window.__TAURI_INTERNALS__={invoke:window.invokeBridge}; });
      await page.goto(origin);
      const item = id => page.getByTestId(id);
      await item('choose-folder').waitFor();
      if (launch===1 && !legacy) {
        await item('choose-folder').click();
        await page.getByText('Selection cancelled.',{exact:true}).waitFor();
        await item('choose-folder').click();
        await item('cancel-import').click();
        await item('cancel-import').waitFor({state:'hidden'});
        assert.equal(revoked,1);
        assert.deepEqual(await rpc('projects.list'),{projects:[]});
        await item('choose-folder').click();
        assert.equal(await item('pending-sha').textContent(),sha);
        await item('project-description').fill('Stored locally');
        await item('confirm-import').click();
      }
      assert.equal(await item('saved-description').textContent(),legacy ? 'Imported locally' : 'Stored locally');
      assert.equal(await item('project-sha').textContent(),sha);
      const id = await item('project-card').getAttribute('data-project-id');
      assert.ok(id);
      if (launch===1) projectId=id;
      else { assert.equal(picks,0); assert.equal(id,projectId); }
      if (launch===2) git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid',
        '-c','commit.gpgsign=false','commit','--allow-empty','-m','Advance');
      await item('check-repository').click();
      await item('repository-health').waitFor({timeout:5000});
      assert.equal(await item('repository-health').getAttribute('data-head-sha'),git('rev-parse','HEAD'));
      assert.equal(await item('repository-health').getAttribute('data-changed'),String(launch===2));
      if (launch===2) {
        assert.equal(await item('review-tip').textContent(),sha);
        git('branch','-D','review/local');
        await item('check-repository').click();
        await page.getByText('Saved review branch unavailable.',{exact:true}).waitFor();
        assert.equal(await item('saved-branch').textContent(),'review/local');
      }
      assert.match(await item('git-status').textContent(), /\d+\.\d+\.\d+/);
      if (launch===1 && legacy) {
        assert.equal(picks,0);
        assert.equal(await item('project-instructions').inputValue(),'Check boundaries');
        assert.equal(await item('review-tip').textContent(),sha);
      }
      if (launch===1) {
        await item('target-branch').fill('review/missing');
        await item('save-branch').click();
        await page.getByText(/Review branch could not be saved/).waitFor();
        assert.equal((await rpc('workspace.bootstrap')).summaries[0].targetBranch,legacy ? 'review/local' : null);
        await item('target-branch').fill('review/local');
        await item('save-branch').click();
        await page.getByText('Review branch saved locally.',{exact:true}).waitFor();
        assert.equal(await item('saved-branch').getAttribute('data-head-sha'),sha);
        assert.equal(git('branch','--show-current'),'main');
        await item('project-instructions').fill('password=fixture');
        await item('save-instructions').click();
        await page.getByText(/Instructions could not be saved/).waitFor();
        assert.equal((await rpc('workspace.bootstrap')).summaries[0].instructions,legacy ? 'Check boundaries' : '');
        await item('project-instructions').fill('Check local conventions');
        await item('save-instructions').click();
        await page.getByText('Project instructions saved locally.',{exact:true}).waitFor();
      }
      assert.equal(await item('saved-branch').textContent(),'review/local');
      assert.equal(await item('project-instructions').inputValue(),'Check local conventions');
      await item('review-limits').click();
      if (launch===1) {
        await item('token-budget').fill('64000');
        await item('max-concurrency').fill('2');
        await item('save-limits').click();
        await page.getByText('Review limits saved locally.',{exact:true}).waitFor();
      } else {
        assert.equal(await item('token-budget').inputValue(),'64000');
        assert.equal(await item('max-concurrency').inputValue(),'2');
      }
      await page.context().close();
      assert.equal((await rpc('system.shutdown',{timeoutMs:3000})).walCheckpointed,true);
      assert.equal((await exit)[0],0);
    } finally { clearTimeout(deadline); if (child.exitCode===null) child.kill(); }
  }
});
}
