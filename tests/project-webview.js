// Injected only by the ci-webview test build in the isolated hosted profile.
(async () => {
  const find = id => document.querySelector('[data-testid="' + id + '"]');
  async function until(predicate) {
    for (let i = 0; i < 600; i++) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Project workflow did not reach expected state');
  }
  const sha = '018aa86ac184522052cbc9269bc8d781f845143e';
  const name = 'Project Fixture';
  const description = 'Review locally, keep settings';
  await until(() => Number(find('choose-folder')?.dataset.launchCount) > 0);
  const launchCount = Number(find('choose-folder').dataset.launchCount);
  if (launchCount === 1) {
    if (find('project-card')) throw new Error('Expected empty profile');
    if (navigator.userAgent.includes('Windows')) {
      find('choose-folder').click();
      await until(() => find('project-status')?.textContent === 'Selection cancelled.');
      if (find('project-card') || find('pending-sha')) throw new Error('Cancel retained a project');
    }
    find('choose-folder').click();
    await until(() => find('pending-sha')?.textContent.includes(sha) &&
      find('pending-name')?.textContent.includes(name));
    if (find('project-card')) throw new Error('Imported without confirmation');
    const field = find('project-description');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, description);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 100));
    find('confirm-import').click();
  } else if (launchCount !== 2) throw new Error('Unexpected launch count');
  await until(() => document.querySelectorAll('[data-testid="project-card"]').length === 1 &&
    find('project-card').dataset.projectId &&
    find('project-name')?.textContent.includes(name) &&
    find('project-sha')?.textContent.includes(sha) &&
    find('saved-description')?.textContent.includes(description));
  if (!/\d+\.\d+\.\d+/.test(find('git-status')?.textContent)) throw new Error('Missing Git version');
  find('check-repository').click();
  await until(() => find('repository-health')?.dataset.headSha === sha &&
    find('repository-health').dataset.changed === 'false');
  if (launchCount === 2) await until(() => find('review-tip')?.textContent === sha);
  const edit = (id, value) => {
    const field = find(id);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  if (launchCount === 1) {
    edit('target-branch', 'main');
    find('save-branch').click();
    await until(() => find('saved-branch')?.dataset.headSha === sha);
    edit('project-instructions', 'Check local conventions');
    await new Promise(resolve => setTimeout(resolve, 100));
    find('save-instructions').click();
    await until(() => find('project-status')?.textContent === 'Project instructions saved locally.');
  }
  if (find('saved-branch').textContent !== 'main') throw new Error('Review branch lost');
  if (find('project-instructions').value !== 'Check local conventions') throw new Error('Instructions lost');
  find('review-limits').click();
  await until(() => find('token-budget'));
  if (launchCount === 1) {
    edit('token-budget', '64000');
    edit('max-concurrency', '2');
    find('save-limits').click();
    await until(() => find('project-status')?.textContent === 'Review limits saved locally.');
  } else if (find('token-budget').value !== '64000' || find('max-concurrency').value !== '2') {
    throw new Error('Workspace limits lost');
  }
  await window.__TAURI_INTERNALS__.invoke('project_verified', {launchCount});
})();
